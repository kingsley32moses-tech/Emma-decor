import pg from "pg";
const { Pool } = pg;
const configuredPoolMax = Number.parseInt(process.env.PG_POOL_MAX || "10", 10);
const poolMax = Number.isInteger(configuredPoolMax) && configuredPoolMax >= 1 && configuredPoolMax <= 50
  ? configuredPoolMax
  : 10;
if (process.env.PG_POOL_MAX && poolMax !== configuredPoolMax) {
  console.warn("Invalid PG_POOL_MAX value. Using the safe default of 10 connections.");
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
  max: poolMax,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
  keepAlive: true
});
pool.on("error", error => console.error("Unexpected PostgreSQL pool error:", error));

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schools (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL,
      email TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      name TEXT NOT NULL, email TEXT NOT NULL, password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','teacher','student','parent')),
      class_id INTEGER, created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(school_id,email)
    );
    CREATE TABLE IF NOT EXISTS classes (
      id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      name TEXT NOT NULL, year_group TEXT, created_at TIMESTAMPTZ DEFAULT NOW()
    );
    -- Existing deployments may have a users table created before class assignment
    -- was introduced. Add the nullable column before attaching its foreign key.
    ALTER TABLE users ADD COLUMN IF NOT EXISTS class_id INTEGER;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_file TEXT DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
    CREATE TABLE IF NOT EXISTS user_password_history (
      id BIGSERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS user_password_history_recent_idx ON user_password_history(user_id, created_at DESC);
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS logo_file TEXT DEFAULT '';
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname='users_class_id_fkey' AND conrelid='users'::regclass
      ) THEN
        -- Do not make startup fail or rewrite legacy records if an older database
        -- contains a class_id that no longer has a matching class row.
        IF NOT EXISTS (
          SELECT 1 FROM users u
          LEFT JOIN classes c ON c.id=u.class_id
          WHERE u.class_id IS NOT NULL AND c.id IS NULL
        ) THEN
          ALTER TABLE users ADD CONSTRAINT users_class_id_fkey
            FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL;
        ELSE
          RAISE NOTICE 'Skipped users.class_id foreign key: legacy orphan class references need manual review.';
        END IF;
      END IF;
    END $$;
    CREATE TABLE IF NOT EXISTS assignments (
      id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id), class_id INTEGER REFERENCES classes(id),
      title TEXT NOT NULL, subject TEXT NOT NULL, instructions TEXT NOT NULL,
      due_at TIMESTAMPTZ, publish_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT NOW()
    );
    ALTER TABLE assignments ADD COLUMN IF NOT EXISTS publish_at TIMESTAMPTZ;
    CREATE TABLE IF NOT EXISTS submissions (
      id SERIAL PRIMARY KEY, assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id), answer TEXT, file_name TEXT,
      score NUMERIC, feedback TEXT, submitted_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(assignment_id,student_id)
    );
    -- Append-only snapshots keep every homework submission, including resubmissions.
    CREATE TABLE IF NOT EXISTS submission_attempt_history (
      id BIGSERIAL PRIMARY KEY,
      submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id),
      answer TEXT, file_name TEXT, score NUMERIC, feedback TEXT,
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS submission_history_student_idx ON submission_attempt_history(student_id,submitted_at DESC);
    INSERT INTO submission_attempt_history(submission_id,student_id,answer,file_name,score,feedback,submitted_at)
      SELECT id,student_id,answer,file_name,score,feedback,submitted_at FROM submissions s
      WHERE NOT EXISTS (SELECT 1 FROM submission_attempt_history h WHERE h.submission_id=s.id);
    CREATE TABLE IF NOT EXISTS materials (
      id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      uploader_id INTEGER NOT NULL REFERENCES users(id), class_id INTEGER REFERENCES classes(id),
      title TEXT NOT NULL, subject TEXT NOT NULL, original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL, mime_type TEXT NOT NULL, visibility TEXT NOT NULL DEFAULT 'class',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    ALTER TABLE materials ADD COLUMN IF NOT EXISTS thumbnail_name TEXT;
    -- Library sharing and moderation are additive; existing school materials remain approved.
    ALTER TABLE materials ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved';
    ALTER TABLE materials ADD COLUMN IF NOT EXISTS moderated_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE materials ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;
    ALTER TABLE materials ADD COLUMN IF NOT EXISTS moderation_note TEXT DEFAULT '';
    ALTER TABLE materials ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    CREATE INDEX IF NOT EXISTS materials_visibility_status_idx ON materials(visibility,moderation_status,created_at DESC);
    CREATE INDEX IF NOT EXISTS materials_school_visibility_idx ON materials(school_id,visibility,created_at DESC);
    CREATE TABLE IF NOT EXISTS material_saves (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(user_id,material_id)
    );
    CREATE INDEX IF NOT EXISTS material_saves_user_date_idx ON material_saves(user_id,saved_at DESC);
    CREATE TABLE IF NOT EXISTS material_reports (
      id BIGSERIAL PRIMARY KEY, material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL, details TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reviewed','dismissed')),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL, reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(material_id,reporter_id)
    );
    CREATE INDEX IF NOT EXISTS material_reports_status_date_idx ON material_reports(status,created_at DESC);
    CREATE TABLE IF NOT EXISTS study_sessions (
      id SERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL, topic TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 1 AND 720),
      effectiveness INTEGER NOT NULL CHECK (effectiveness BETWEEN 1 AND 5),
      reflection TEXT DEFAULT '', studied_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS study_sessions_student_date_idx ON study_sessions(student_id, studied_at DESC);
    -- School-configured achievement bands; no rank is inferred until the school saves its own scale.
    CREATE TABLE IF NOT EXISTS school_grade_bands (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      grade_code TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      min_percent NUMERIC(5,2) NOT NULL CHECK(min_percent>=0 AND min_percent<=100),
      max_percent NUMERIC(5,2) NOT NULL CHECK(max_percent>=0 AND max_percent<=100),
      rank_order INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(school_id,grade_code), CHECK(min_percent<=max_percent)
    );
    CREATE INDEX IF NOT EXISTS school_grade_bands_order_idx ON school_grade_bands(school_id,rank_order);
    -- Append-only snapshots distinguish current mastery from a previously achieved rank.
    CREATE TABLE IF NOT EXISTS student_subject_mastery_history (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      grade_code TEXT,
      evidence_status TEXT NOT NULL CHECK(evidence_status IN ('verified','needs_reassessment','declining','insufficient_evidence')),
      evidence_average NUMERIC(6,2),
      assessment_count INTEGER NOT NULL DEFAULT 0,
      latest_assessment_at TIMESTAMPTZ,
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS subject_mastery_history_lookup_idx
      ON student_subject_mastery_history(school_id,student_id,subject,recorded_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS subject_mastery_history_signature_idx
      ON student_subject_mastery_history(
        school_id,student_id,subject,COALESCE(grade_code,''),evidence_status,
        COALESCE(evidence_average,-1),assessment_count,
        COALESCE(latest_assessment_at,'epoch'::timestamptz)
      );
    -- Shared school policy: administrators define the permitted verification methods; teachers choose per activity.
    CREATE TABLE IF NOT EXISTS school_academic_policies (
      school_id INTEGER PRIMARY KEY REFERENCES schools(id) ON DELETE CASCADE,
      allowed_methods JSONB NOT NULL DEFAULT '["quiz_assessment","show_working","oral_explanation","practical_evidence","learning_journal","open_book_application"]'::jsonb,
      default_methods JSONB NOT NULL DEFAULT '["quiz_assessment","show_working","open_book_application"]'::jsonb,
      require_teacher_review BOOLEAN NOT NULL DEFAULT TRUE,
      teacher_can_customize BOOLEAN NOT NULL DEFAULT TRUE,
      class_ranking BOOLEAN NOT NULL DEFAULT TRUE,
      school_ranking BOOLEAN NOT NULL DEFAULT TRUE,
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    -- Daily work is assigned to an individual student, even when created for a whole class.
    CREATE TABLE IF NOT EXISTS daily_learning_tasks (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assigned_by INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'General',
      instructions TEXT NOT NULL DEFAULT '',
      task_date DATE NOT NULL DEFAULT CURRENT_DATE,
      due_at TIMESTAMPTZ,
      estimated_minutes INTEGER NOT NULL DEFAULT 30 CHECK(estimated_minutes BETWEEN 1 AND 720),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','submitted','approved','needs_revision')),
      completion_note TEXT DEFAULT '',
      submitted_at TIMESTAMPTZ,
      reviewed_by INTEGER REFERENCES users(id),
      reviewed_at TIMESTAMPTZ,
      review_note TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS daily_learning_tasks_student_date_idx ON daily_learning_tasks(school_id,student_id,task_date DESC,status);
    CREATE INDEX IF NOT EXISTS daily_learning_tasks_due_idx ON daily_learning_tasks(school_id,due_at,status);
    ALTER TABLE daily_learning_tasks ADD COLUMN IF NOT EXISTS verification_methods JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE daily_learning_tasks ADD COLUMN IF NOT EXISTS evidence_note TEXT NOT NULL DEFAULT '';
    ALTER TABLE daily_learning_tasks ADD COLUMN IF NOT EXISTS evidence_file TEXT DEFAULT '';
    ALTER TABLE daily_learning_tasks ADD COLUMN IF NOT EXISTS evidence_name TEXT DEFAULT '';
    ALTER TABLE daily_learning_tasks ADD COLUMN IF NOT EXISTS evidence_mime TEXT DEFAULT '';
    -- Server-timestamped focus sessions provide a more reliable study activity record than a manual timer entry.
    CREATE TABLE IF NOT EXISTS learning_focus_sessions (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id BIGINT REFERENCES daily_learning_tasks(id) ON DELETE SET NULL,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ended_at TIMESTAMPTZ,
      duration_seconds INTEGER,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','abandoned')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK(duration_seconds IS NULL OR duration_seconds BETWEEN 60 AND 14400)
    );
    ALTER TABLE learning_focus_sessions ADD COLUMN IF NOT EXISTS active_seconds INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE learning_focus_sessions ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    CREATE INDEX IF NOT EXISTS learning_focus_student_idx ON learning_focus_sessions(school_id,student_id,started_at DESC);
    -- Personal study planning and resource-linked study journeys are additive.
    CREATE TABLE IF NOT EXISTS student_study_schedule (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      weekday SMALLINT NOT NULL CHECK(weekday BETWEEN 0 AND 6),
      subject TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT '',
      starts_at TIME NOT NULL,
      ends_at TIME NOT NULL,
      resource_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK(ends_at>starts_at)
    );
    CREATE INDEX IF NOT EXISTS student_study_schedule_idx ON student_study_schedule(school_id,student_id,weekday,starts_at);
    CREATE TABLE IF NOT EXISTS resource_study_journeys (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT '',
      method TEXT NOT NULL CHECK(method IN ('normal','2x','pomodoro')),
      target_minutes INTEGER NOT NULL DEFAULT 30 CHECK(target_minutes BETWEEN 1 AND 720),
      page_seconds INTEGER NOT NULL DEFAULT 90 CHECK(page_seconds BETWEEN 15 AND 1800),
      break_minutes INTEGER NOT NULL DEFAULT 5 CHECK(break_minutes BETWEEN 1 AND 60),
      break_after_pages INTEGER NOT NULL DEFAULT 1 CHECK(break_after_pages BETWEEN 1 AND 30),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','completed','abandoned')),
      current_page INTEGER NOT NULL DEFAULT 1,
      total_pages INTEGER,
      pages_visited JSONB NOT NULL DEFAULT '[]'::jsonb,
      active_seconds INTEGER NOT NULL DEFAULT 0 CHECK(active_seconds>=0),
      resumed_at TIMESTAMPTZ DEFAULT NOW(),
      paused_at TIMESTAMPTZ,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ended_at TIMESTAMPTZ,
      reflections JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS resource_study_journeys_student_idx ON resource_study_journeys(school_id,student_id,started_at DESC);
    ALTER TABLE resource_study_journeys ADD COLUMN IF NOT EXISTS break_mode TEXT NOT NULL DEFAULT 'pages';
    ALTER TABLE resource_study_journeys ADD COLUMN IF NOT EXISTS break_interval_minutes INTEGER NOT NULL DEFAULT 25;
    CREATE TABLE IF NOT EXISTS resource_study_recalls (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      journey_id BIGINT NOT NULL REFERENCES resource_study_journeys(id) ON DELETE CASCADE,
      page_number INTEGER NOT NULL CHECK(page_number>=1),
      question TEXT NOT NULL DEFAULT '',
      answer TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS resource_study_recalls_owner_idx ON resource_study_recalls(school_id,student_id,material_id,created_at DESC);
    CREATE TABLE IF NOT EXISTS resource_study_notes (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      page_number INTEGER NOT NULL DEFAULT 1 CHECK(page_number>=1),
      content TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      shared_with_teacher BOOLEAN NOT NULL DEFAULT FALSE,
      UNIQUE(student_id,material_id,page_number)
    );
    ALTER TABLE resource_study_notes ADD COLUMN IF NOT EXISTS shared_with_teacher BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE TABLE IF NOT EXISTS resource_study_bookmarks (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      page_number INTEGER NOT NULL CHECK(page_number>=1),
      label TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(student_id,material_id,page_number)
    );
    CREATE TABLE IF NOT EXISTS resource_study_progress (
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
      last_page INTEGER NOT NULL DEFAULT 1 CHECK(last_page>=1),
      total_pages INTEGER,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(student_id,material_id)
    );
    CREATE TABLE IF NOT EXISTS quizzes (
      id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id), class_id INTEGER REFERENCES classes(id),
      title TEXT NOT NULL, subject TEXT NOT NULL, instructions TEXT DEFAULT '',
      questions JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id SERIAL PRIMARY KEY, quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      answers JSONB NOT NULL, score INTEGER NOT NULL, total INTEGER NOT NULL,
      completed_at TIMESTAMPTZ DEFAULT NOW(), UNIQUE(quiz_id,student_id)
    );
    CREATE INDEX IF NOT EXISTS quiz_attempts_student_idx ON quiz_attempts(student_id,completed_at DESC);
    -- Keep a permanent record of each quiz attempt; quiz_attempts remains the latest-result summary.
    CREATE TABLE IF NOT EXISTS quiz_attempt_history (
      id BIGSERIAL PRIMARY KEY,
      quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id),
      answers JSONB NOT NULL, score INTEGER NOT NULL, total INTEGER NOT NULL,
      completed_at TIMESTAMPTZ NOT NULL,
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS quiz_attempt_history_student_idx ON quiz_attempt_history(student_id,completed_at DESC);
    INSERT INTO quiz_attempt_history(quiz_id,student_id,answers,score,total,completed_at)
      SELECT qa.quiz_id,qa.student_id,qa.answers,qa.score,qa.total,qa.completed_at FROM quiz_attempts qa
      WHERE NOT EXISTS (SELECT 1 FROM quiz_attempt_history h WHERE h.quiz_id=qa.quiz_id AND h.student_id=qa.student_id AND h.completed_at=qa.completed_at);
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS location TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS website TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS education_level TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS programmes TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS facilities TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS admissions TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS achievements TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS cover_url TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE schools ALTER COLUMN is_public SET DEFAULT FALSE;
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS is_independent BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS school_type TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS student_population TEXT DEFAULT '';
    ALTER TABLE schools ADD COLUMN IF NOT EXISTS onboarding_priority TEXT DEFAULT '';
    CREATE TABLE IF NOT EXISTS membership_requests (
      id SERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      relationship TEXT NOT NULL CHECK (relationship IN ('student','parent','teacher','staff')),
      password_hash TEXT NOT NULL,
      existing_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      message TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    ALTER TABLE membership_requests ADD COLUMN IF NOT EXISTS existing_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM membership_requests WHERE status='pending'
        GROUP BY school_id,lower(email) HAVING COUNT(*)>1
      ) THEN
        CREATE UNIQUE INDEX IF NOT EXISTS membership_requests_pending_email_idx ON membership_requests(school_id,lower(email)) WHERE status='pending';
      ELSE
        CREATE INDEX IF NOT EXISTS membership_requests_pending_email_lookup_idx ON membership_requests(school_id,lower(email),status);
        RAISE NOTICE 'Skipped membership request uniqueness index: duplicate pending requests need manual review.';
      END IF;
    END $$;
    CREATE INDEX IF NOT EXISTS membership_requests_school_status_idx ON membership_requests(school_id,status,created_at DESC);
    CREATE TABLE IF NOT EXISTS community_posts (
      id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
      audience TEXT NOT NULL DEFAULT 'school' CHECK (audience IN ('school','staff','students','parents')),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    -- Additive post metadata only; existing posts and identifiers are preserved.
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'discussion';
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS image_data TEXT;
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS background_style TEXT NOT NULL DEFAULT 'plain';
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS destination_type TEXT NOT NULL DEFAULT 'school';
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS removed_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS removal_reason TEXT NOT NULL DEFAULT '';
    CREATE INDEX IF NOT EXISTS community_posts_publish_idx ON community_posts(school_id,scheduled_at,pinned,created_at DESC);
    CREATE INDEX IF NOT EXISTS community_posts_school_date_idx ON community_posts(school_id,created_at DESC);
    CREATE TABLE IF NOT EXISTS community_post_reactions (
      post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reaction TEXT NOT NULL DEFAULT 'like' CHECK (reaction IN ('like','insightful','helpful')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(post_id,user_id)
    );
    CREATE INDEX IF NOT EXISTS community_post_reactions_post_idx ON community_post_reactions(post_id);
    CREATE TABLE IF NOT EXISTS community_post_comments (
      id SERIAL PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS community_post_comments_post_idx ON community_post_comments(post_id,created_at);
    CREATE TABLE IF NOT EXISTS school_groups (
      id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      name TEXT NOT NULL, description TEXT DEFAULT '', group_type TEXT NOT NULL DEFAULT 'community',
      created_by INTEGER NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(school_id,name)
    );
    ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS group_id INTEGER REFERENCES school_groups(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS community_posts_destination_idx ON community_posts(school_id,destination_type,group_id,created_at DESC);
    CREATE TABLE IF NOT EXISTS group_members (
      group_id INTEGER NOT NULL REFERENCES school_groups(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at TIMESTAMPTZ DEFAULT NOW(), PRIMARY KEY(group_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS community_post_moderation (
      id BIGSERIAL PRIMARY KEY, post_id INTEGER NOT NULL, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      moderator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, action TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS community_post_moderation_post_idx ON community_post_moderation(post_id,created_at DESC);
    CREATE TABLE IF NOT EXISTS study_group_messages (
      id SERIAL PRIMARY KEY, group_id INTEGER NOT NULL REFERENCES school_groups(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 8000),
      message_type TEXT NOT NULL DEFAULT 'discussion' CHECK (message_type IN ('discussion','note','question')),
      resource_title TEXT DEFAULT '', resource_url TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS study_group_messages_group_date_idx ON study_group_messages(group_id,created_at);
    -- Acedia Live meetings are school-scoped and can optionally belong to a study group.
    CREATE TABLE IF NOT EXISTS live_meetings (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      group_id INTEGER REFERENCES school_groups(id) ON DELETE CASCADE,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL CHECK(char_length(title) BETWEEN 3 AND 140),
      description TEXT NOT NULL DEFAULT '', room_name TEXT NOT NULL UNIQUE,
      meeting_type TEXT NOT NULL DEFAULT 'study' CHECK(meeting_type IN ('study','lesson','consultation')),
      scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','cancelled','completed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS live_meetings_school_date_idx ON live_meetings(school_id,scheduled_at DESC);
    CREATE INDEX IF NOT EXISTS live_meetings_group_date_idx ON live_meetings(group_id,scheduled_at DESC);
    -- Optional class/subject targeting for online lessons; additive for existing meetings.
    ALTER TABLE live_meetings ADD COLUMN IF NOT EXISTS class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL;
    ALTER TABLE live_meetings ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT '';
    CREATE INDEX IF NOT EXISTS live_meetings_class_date_idx ON live_meetings(school_id,class_id,scheduled_at);
    CREATE TABLE IF NOT EXISTS school_events (
      id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      title TEXT NOT NULL, description TEXT DEFAULT '', location TEXT DEFAULT '',
      starts_at TIMESTAMPTZ NOT NULL, created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS school_events_date_idx ON school_events(school_id,starts_at);
    CREATE TABLE IF NOT EXISTS direct_messages (
      id SERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
      created_at TIMESTAMPTZ DEFAULT NOW(), read_at TIMESTAMPTZ,
      CHECK(sender_id <> recipient_id)
    );
    CREATE INDEX IF NOT EXISTS direct_messages_thread_idx ON direct_messages(school_id,sender_id,recipient_id,created_at);
    -- School operations: additive, tenant-scoped records.
    CREATE TABLE IF NOT EXISTS attendance_records (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      attendance_date DATE NOT NULL, status TEXT NOT NULL CHECK(status IN ('present','absent','late','excused')),
      note TEXT DEFAULT '', marked_by INTEGER NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(school_id,student_id,attendance_date)
    );
    CREATE INDEX IF NOT EXISTS attendance_school_date_idx ON attendance_records(school_id,attendance_date DESC);
    CREATE TABLE IF NOT EXISTS fee_records (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      description TEXT NOT NULL, amount NUMERIC(12,2) NOT NULL CHECK(amount > 0), currency TEXT NOT NULL DEFAULT 'MWK',
      due_date DATE, status TEXT NOT NULL DEFAULT 'unpaid' CHECK(status IN ('unpaid','part-paid','paid','waived')),
      amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK(amount_paid >= 0), notes TEXT DEFAULT '',
      created_by INTEGER NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW(),
      CHECK(amount_paid <= amount)
    );
    CREATE INDEX IF NOT EXISTS fee_records_school_student_idx ON fee_records(school_id,student_id,created_at DESC);
    CREATE TABLE IF NOT EXISTS fee_installments (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      fee_record_id BIGINT NOT NULL REFERENCES fee_records(id) ON DELETE CASCADE,
      installment_no INTEGER NOT NULL CHECK(installment_no>0), amount NUMERIC(12,2) NOT NULL CHECK(amount>0),
      amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK(amount_paid>=0 AND amount_paid<=amount),
      due_date DATE NOT NULL, status TEXT NOT NULL DEFAULT 'unpaid' CHECK(status IN ('unpaid','part-paid','paid')),
      created_at TIMESTAMPTZ DEFAULT NOW(), UNIQUE(fee_record_id,installment_no)
    );
    CREATE INDEX IF NOT EXISTS fee_installments_due_idx ON fee_installments(school_id,due_date,status);
    CREATE TABLE IF NOT EXISTS fee_payment_transactions (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      fee_record_id BIGINT NOT NULL REFERENCES fee_records(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount NUMERIC(12,2) NOT NULL CHECK(amount>0), currency TEXT NOT NULL DEFAULT 'MWK',
      payment_date DATE NOT NULL DEFAULT CURRENT_DATE, method TEXT NOT NULL DEFAULT 'Cash',
      reference TEXT DEFAULT '', notes TEXT DEFAULT '', received_by INTEGER NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS fee_payments_record_idx ON fee_payment_transactions(school_id,fee_record_id,created_at DESC);
    CREATE TABLE IF NOT EXISTS timetable_entries (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      subject TEXT NOT NULL, teacher_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      weekday SMALLINT NOT NULL CHECK(weekday BETWEEN 1 AND 7), starts_at TIME NOT NULL, ends_at TIME NOT NULL,
      room TEXT DEFAULT '', created_by INTEGER NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW(),
      CHECK(ends_at > starts_at)
    );
    CREATE INDEX IF NOT EXISTS timetable_school_class_idx ON timetable_entries(school_id,class_id,weekday,starts_at);
    CREATE TABLE IF NOT EXISTS student_admissions (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      admission_number TEXT NOT NULL, admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
      previous_school TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'enrolled' CHECK(status IN ('enrolled','withdrawn','transferred')),
      created_by INTEGER NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(school_id,admission_number), UNIQUE(school_id,student_id)
    );
    CREATE TABLE IF NOT EXISTS teacher_profiles (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      qualification TEXT DEFAULT '', specialization TEXT DEFAULT '', phone TEXT DEFAULT '',
      employment_date DATE, staff_number TEXT DEFAULT '', created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(school_id,teacher_id)
    );
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM teacher_profiles WHERE staff_number<>''
        GROUP BY school_id,staff_number HAVING COUNT(*)>1
      ) THEN
        CREATE UNIQUE INDEX IF NOT EXISTS teacher_staff_number_unique_idx ON teacher_profiles(school_id,staff_number) WHERE staff_number<>'';
      ELSE
        CREATE INDEX IF NOT EXISTS teacher_staff_number_lookup_idx ON teacher_profiles(school_id,staff_number);
        RAISE NOTICE 'Skipped teacher staff-number uniqueness index: duplicate legacy staff numbers need manual review.';
      END IF;
    END $$;
    CREATE TABLE IF NOT EXISTS student_transfers (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      from_class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      to_class_id INTEGER NOT NULL REFERENCES classes(id), reason TEXT DEFAULT '',
      transferred_by INTEGER NOT NULL REFERENCES users(id), transferred_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS examinations (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      title TEXT NOT NULL, term TEXT DEFAULT '', academic_year TEXT DEFAULT '',
      starts_on DATE, ends_on DATE, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','completed')),
      created_by INTEGER NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS exam_results (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      exam_id BIGINT NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL, score NUMERIC(6,2) NOT NULL CHECK(score>=0), max_score NUMERIC(6,2) NOT NULL CHECK(max_score>0),
      teacher_comment TEXT DEFAULT '', entered_by INTEGER NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(exam_id,student_id,subject), CHECK(score<=max_score)
    );
    CREATE TABLE IF NOT EXISTS guardian_links (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      relationship TEXT NOT NULL DEFAULT 'Parent', verified BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW(), UNIQUE(school_id,parent_id,student_id), CHECK(parent_id<>student_id)
    );
    CREATE TABLE IF NOT EXISTS school_documents (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      title TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'General', original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL, mime_type TEXT NOT NULL, uploaded_by INTEGER NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS teacher_lesson_plans (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      subject TEXT NOT NULL, topic TEXT NOT NULL, learning_objectives TEXT NOT NULL DEFAULT '',
      activities TEXT NOT NULL DEFAULT '', resources TEXT NOT NULL DEFAULT '', assessment TEXT NOT NULL DEFAULT '',
      lesson_date DATE, duration_minutes INTEGER NOT NULL DEFAULT 40 CHECK(duration_minutes BETWEEN 5 AND 300),
      status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','taught','deferred')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS teacher_lesson_plans_scope_idx ON teacher_lesson_plans(school_id,class_id,lesson_date DESC);
    CREATE TABLE IF NOT EXISTS learning_courses (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      source_material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL, title TEXT NOT NULL, subject TEXT NOT NULL,
      learning_outcome TEXT NOT NULL DEFAULT '', assessment_approach TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published','archived')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS learning_course_lessons (
      id BIGSERIAL PRIMARY KEY, course_id BIGINT NOT NULL REFERENCES learning_courses(id) ON DELETE CASCADE,
      position INTEGER NOT NULL, title TEXT NOT NULL, source_content TEXT NOT NULL DEFAULT '', learning_objectives TEXT NOT NULL DEFAULT '',
      lesson_type TEXT NOT NULL DEFAULT 'reading' CHECK(lesson_type IN ('reading','worked_example','activity','discussion','assessment')),
      UNIQUE(course_id,position)
    );
    CREATE INDEX IF NOT EXISTS learning_courses_class_status_idx ON learning_courses(school_id,class_id,status,created_at DESC);
    ALTER TABLE learning_courses ADD COLUMN IF NOT EXISTS source_material_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE learning_courses ADD COLUMN IF NOT EXISTS course_topic TEXT NOT NULL DEFAULT '';
    ALTER TABLE learning_course_lessons ADD COLUMN IF NOT EXISTS lesson_type TEXT NOT NULL DEFAULT 'reading';
    CREATE TABLE IF NOT EXISTS learning_course_versions (
      id BIGSERIAL PRIMARY KEY, course_id BIGINT NOT NULL REFERENCES learning_courses(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL CHECK(version_number > 0), snapshot JSONB NOT NULL,
      change_note TEXT NOT NULL DEFAULT '', created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(course_id,version_number)
    );
    CREATE INDEX IF NOT EXISTS learning_course_versions_course_idx ON learning_course_versions(course_id,version_number DESC);
    CREATE TABLE IF NOT EXISTS teacher_question_bank (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL, topic TEXT NOT NULL DEFAULT '', question TEXT NOT NULL,
      question_type TEXT NOT NULL DEFAULT 'short_answer' CHECK(question_type IN ('multiple_choice','short_answer','true_false','essay')),
      options JSONB NOT NULL DEFAULT '[]'::jsonb, answer TEXT NOT NULL DEFAULT '', marks NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK(marks>0),
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS teacher_question_bank_scope_idx ON teacher_question_bank(school_id,subject,created_at DESC);
    CREATE TABLE IF NOT EXISTS student_intervention_cases (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL DEFAULT '', concern TEXT NOT NULL, action_plan TEXT NOT NULL,
      review_date DATE, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','resolved','closed')),
      outcome_notes TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS student_intervention_scope_idx ON student_intervention_cases(school_id,student_id,status,created_at DESC);
    CREATE INDEX IF NOT EXISTS exam_results_student_idx ON exam_results(school_id,student_id,exam_id);
    CREATE INDEX IF NOT EXISTS guardian_links_student_idx ON guardian_links(school_id,student_id);
    -- Parent portal, notifications, extended finance, library circulation and accountability.
    CREATE TABLE IF NOT EXISTS user_notifications (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'general',
      link TEXT DEFAULT '', read_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS notifications_user_idx ON user_notifications(school_id,user_id,created_at DESC);
    CREATE TABLE IF NOT EXISTS fee_structures (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      name TEXT NOT NULL, amount NUMERIC(12,2) NOT NULL CHECK(amount>0), currency TEXT NOT NULL DEFAULT 'MWK',
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL, academic_year TEXT DEFAULT '', term TEXT DEFAULT '',
      due_date DATE, active BOOLEAN NOT NULL DEFAULT TRUE, created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS school_expenses (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      description TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'General', amount NUMERIC(12,2) NOT NULL CHECK(amount>0),
      currency TEXT NOT NULL DEFAULT 'MWK', expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
      reference TEXT DEFAULT '', notes TEXT DEFAULT '', recorded_by INTEGER NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS school_expenses_date_idx ON school_expenses(school_id,expense_date DESC);
    CREATE TABLE IF NOT EXISTS library_items (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      title TEXT NOT NULL, author TEXT DEFAULT '', isbn TEXT DEFAULT '', category TEXT DEFAULT 'General',
      copies_total INTEGER NOT NULL DEFAULT 1 CHECK(copies_total>0), copies_available INTEGER NOT NULL DEFAULT 1 CHECK(copies_available>=0),
      shelf_location TEXT DEFAULT '', created_by INTEGER NOT NULL REFERENCES users(id), created_at TIMESTAMPTZ DEFAULT NOW(),
      CHECK(copies_available<=copies_total)
    );
    CREATE TABLE IF NOT EXISTS library_loans (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      item_id BIGINT NOT NULL REFERENCES library_items(id) ON DELETE CASCADE,
      borrower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      issued_by INTEGER NOT NULL REFERENCES users(id), issued_at TIMESTAMPTZ DEFAULT NOW(),
      due_at DATE NOT NULL, returned_at TIMESTAMPTZ, status TEXT NOT NULL DEFAULT 'borrowed' CHECK(status IN ('borrowed','returned','lost')),
      fine_amount NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK(fine_amount>=0)
    );
    CREATE INDEX IF NOT EXISTS library_loans_borrower_idx ON library_loans(school_id,borrower_id,status,due_at);
    CREATE TABLE IF NOT EXISTS audit_events (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL, action TEXT NOT NULL,
      entity_type TEXT NOT NULL DEFAULT 'record', entity_id TEXT DEFAULT '', details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS audit_events_school_idx ON audit_events(school_id,created_at DESC);
    -- Acedia platform subscription is independent of school-owned student fees.
    CREATE TABLE IF NOT EXISTS school_subscriptions (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL UNIQUE REFERENCES schools(id) ON DELETE CASCADE,
      plan_name TEXT NOT NULL DEFAULT 'School Monthly', amount NUMERIC(12,2) NOT NULL DEFAULT 200000 CHECK(amount>0),
      currency TEXT NOT NULL DEFAULT 'MWK', status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','past_due','suspended','cancelled')),
      starts_at DATE, ends_at DATE, whatsapp_contact TEXT DEFAULT '', notes TEXT DEFAULT '',
      updated_by TEXT DEFAULT '', updated_at TIMESTAMPTZ DEFAULT NOW(), created_at TIMESTAMPTZ DEFAULT NOW()
    );
    -- Bring forward early installations created before all subscription fields existed.
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS plan_name TEXT NOT NULL DEFAULT 'School Monthly';
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS amount NUMERIC(12,2) NOT NULL DEFAULT 200000;
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'MWK';
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS starts_at DATE;
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS ends_at DATE;
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS whatsapp_contact TEXT DEFAULT '';
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS updated_by TEXT DEFAULT '';
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
    ALTER TABLE school_subscriptions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM school_subscriptions GROUP BY school_id HAVING COUNT(*)>1
      ) THEN
        CREATE UNIQUE INDEX IF NOT EXISTS school_subscriptions_school_id_uidx ON school_subscriptions(school_id);
      ELSE
        CREATE INDEX IF NOT EXISTS school_subscriptions_school_id_lookup_idx ON school_subscriptions(school_id);
        RAISE NOTICE 'Skipped school subscription uniqueness index: duplicate legacy subscriptions need manual review.';
      END IF;
    END $$;
    CREATE TABLE IF NOT EXISTS platform_subscription_payments (
      id BIGSERIAL PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      subscription_id BIGINT NOT NULL REFERENCES school_subscriptions(id) ON DELETE CASCADE,
      amount NUMERIC(12,2) NOT NULL CHECK(amount>0), currency TEXT NOT NULL DEFAULT 'MWK',
      payment_date DATE NOT NULL DEFAULT CURRENT_DATE, method TEXT NOT NULL DEFAULT 'WhatsApp/manual',
      reference TEXT DEFAULT '', notes TEXT DEFAULT '', verified_by TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS platform_payments_school_idx ON platform_subscription_payments(school_id,created_at DESC);
    -- Provider payment attempts are separate from verified receipts. A receipt is
    -- created only after TelcoMW's status endpoint confirms PD (paid).
    CREATE TABLE IF NOT EXISTS telcomw_subscription_payment_intents (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      subscription_id BIGINT NOT NULL REFERENCES school_subscriptions(id) ON DELETE CASCADE,
      reference VARCHAR(20) NOT NULL UNIQUE,
      amount NUMERIC(12,2) NOT NULL CHECK(amount>0),
      currency TEXT NOT NULL DEFAULT 'MWK' CHECK(currency='MWK'),
      channel TEXT NOT NULL CHECK(channel IN ('wallet','card')),
      subscriber TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','failed','cancelled')),
      provider_status TEXT DEFAULT '', provider_comment TEXT DEFAULT '',
      provider_reference TEXT DEFAULT '', provider_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), paid_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS telcomw_intents_school_idx ON telcomw_subscription_payment_intents(school_id,created_at DESC);
    -- PayPal recurring subscription links and webhook idempotency ledger.
    CREATE TABLE IF NOT EXISTS paypal_subscription_links (
      id BIGSERIAL PRIMARY KEY,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      subscription_id BIGINT NOT NULL REFERENCES school_subscriptions(id) ON DELETE CASCADE,
      provider_subscription_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'approval_pending',
      payer_email TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS paypal_subscription_links_school_idx ON paypal_subscription_links(school_id,created_at DESC);
    CREATE TABLE IF NOT EXISTS paypal_webhook_events (
      id BIGSERIAL PRIMARY KEY,
      event_id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL,
      provider_subscription_id TEXT DEFAULT '',
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    INSERT INTO school_subscriptions(school_id)
      SELECT s.id FROM schools s LEFT JOIN school_subscriptions ss ON ss.school_id=s.id WHERE ss.id IS NULL;
  `);
}
