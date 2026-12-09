#!/usr/bin/env node
// Static role-workflow guard audit. These checks protect important authorization
// contracts; they do not replace authenticated browser/API integration tests.
import fs from 'node:fs';
const api = fs.readFileSync(new URL('../server/src/index.js', import.meta.url), 'utf8');
const ui = fs.readFileSync(new URL('../client/src/main.jsx', import.meta.url), 'utf8');
const route = (method, path) => {
  const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:[^/]+/g, '[^/]+');
  const re = new RegExp(`app\\.${method}\\(["']${escaped}["']([\\s\\S]*?)(?=\\napp\\.|\\n\/\/|$)`);
  return api.match(re)?.[1] || '';
};
const checks = [
  ['Student assignment submissions are restricted to student accounts', /app\.post\("\/api\/assignments\/:id\/submit",allow\("student"\)/.test(api)],
  ['Assignment submission checks school, publication time and class membership', api.includes('school_id=$2 AND (publish_at IS NULL OR publish_at<=NOW()) AND (class_id IS NULL OR class_id=(SELECT class_id FROM users WHERE id=$3))')],
  ['Assignment attempts are saved transactionally with submission history', /app\.post\("\/api\/assignments\/:id\/submit"[\s\S]*?BEGIN[\s\S]*?submission_attempt_history[\s\S]*?COMMIT[\s\S]*?ROLLBACK/.test(api)],
  ['Resubmitting an assignment clears its stale score and feedback', api.includes('submitted_at=NOW(),score=NULL,feedback=NULL')],
  ['Student interface explains resubmission and requires a non-empty updated answer', ui.includes('Resubmit answer') && ui.includes('Resubmitting replaces your latest answer and clears its previous mark') && ui.includes('disabled={!(answers[a.id]||"").trim()}')],
  ['Quiz attempts reject non-integer and out-of-range answer indexes', /if\(!answers\.every\(\(answer,index\)=>Number\.isInteger\(answer\)&&answer>=0&&answer<questions\[index\]\.options\.length\)\)/.test(api)],
  ['Quiz scoring compares validated indexes without coercing untrusted values', api.includes('if(answers[i]===Number(question.answerIndex))score++')],
  ['Parents cannot use the general assignment feed', /app\.get\("\/api\/assignments"[\s\S]*?role==="parent"\)return res\.status\(403\)/.test(api)],
  ['Teacher assignment creation is restricted to assigned classes', /app\.post\("\/api\/assignments",allow\("admin","teacher"\)[\s\S]*?assigned classes/.test(api)],
  ['Teacher grading is restricted to their assigned classes', /app\.post\("\/api\/submissions\/:id\/grade",allow\("admin","teacher"\)[\s\S]*?assigned classes/.test(api)],
  ['Teacher gradebook queries are limited to assigned classes', /app\.get\("\/api\/submissions",allow\("admin","teacher"\)[\s\S]*?u\.class_id IN \(SELECT class_id FROM timetable_entries/.test(api)],
  ['Parent child list requires a parent role and verified guardian links', /app\.get\("\/api\/portal\/children",allow\("parent"\)[\s\S]*?g\.verified=TRUE/.test(api)],
  ['Parent child overview verifies the exact guardian-child relationship', api.includes("child.school_id=g.school_id AND child.role='student' WHERE g.school_id=$1 AND g.parent_id=$2 AND g.student_id=$3 AND g.verified=TRUE")],
  ['Student child overview can only expose the signed-in student', /app\.get\("\/api\/portal\/children\/:id\/overview"[\s\S]*?sid!==req\.user\.id/.test(api)],
  ['Parent fee and attendance records are fetched only after guardian verification', /app\.get\("\/api\/portal\/children\/:id\/overview"[\s\S]*?if\(req\.user\.role==='parent'\)[\s\S]*?if\(!g\.rowCount\)[\s\S]*?const \[attendance,fees/.test(api)],
  ['Attendance marking is limited to valid same-school student IDs and known statuses', /app\.post\("\/api\/operations\/attendance"[\s\S]*?Number\.isSafeInteger\(studentKey\)[\s\S]*?isValidDate[\s\S]*?present','absent','late','excused/.test(api)],
  ['Teachers can mark attendance only for their assigned student class', /app\.post\("\/api\/operations\/attendance"[\s\S]*?req\.user\.role==="teacher"[\s\S]*?class_id=\$3 LIMIT 1[\s\S]*?assigned classes/.test(api)],
  ['Student learning tasks are scoped to the signed-in student', /app\.get\("\/api\/learning\/tasks"[\s\S]*?t\.student_id=\$2/.test(api)],
  ['Teacher learning tasks are scoped to assigned classes', /app\.get\("\/api\/learning\/tasks"[\s\S]*?student\.class_id IN \(SELECT class_id FROM timetable_entries/.test(api)],
  ['Student task evidence cannot be read from another student', /app\.get\("\/api\/learning\/tasks\/:id\/evidence"[\s\S]*?r\.student_id\)!==Number\(req\.user\.id\)/.test(api)],
  ['Teacher task evidence access checks assigned classes', /app\.get\("\/api\/learning\/tasks\/:id\/evidence"[\s\S]*?assigned classes/.test(api)],
  ['Teacher task review checks assigned classes before review', /app\.patch\("\/api\/learning\/tasks\/:id\/review",allow\("admin","teacher"\)[\s\S]*?assigned classes/.test(api)],
  ['School administrator-only fee management is enforced at the API', /app\.post\("\/api\/finance\/fees\/:id\/installments",allow\("admin"\)/.test(api) && /app\.post\("\/api\/finance\/expenses",allow\("admin"\)/.test(api)],
  ['Private notification reads are scoped to the signed-in recipient', /app\.get\("\/api\/notifications"[\s\S]*?user_id=\$2/.test(api)],
  ['Exam results require a draft examination and lock its status during saving', /SELECT id,status FROM examinations WHERE id=\$1 AND school_id=\$2 FOR UPDATE/.test(api) && /status!==\"draft\"/.test(api)],
  ['Exam result inputs reject blank or non-numeric coercion values', /typeof v===\"string\"&&v\.trim\(\)!==\"\"&&Number\.isFinite\(Number\(v\)\)/.test(api)],
  ['Exam result writes and publication-state checks share one transaction', /app\.post\(\"\/api\/academic\/exams\/:id\/results[\s\S]*?BEGIN[\s\S]*?FOR UPDATE[\s\S]*?INSERT INTO exam_results[\s\S]*?COMMIT[\s\S]*?ROLLBACK/.test(api)],
  ['Report cards reject malformed or non-positive student IDs before querying records', /app\.get\("\/api\/academic\/report-cards\/:studentId"[\s\S]*?!Number\.isSafeInteger\(sid\)\|\|sid<=0/.test(api)],
  ['Report cards expose only published examination results', /app\.get\("\/api\/academic\/report-cards\/:studentId"[\s\S]*?e\.status='published'/.test(api)],
  ['Parent report cards require an exact verified same-school student relationship', /app\.get\("\/api\/academic\/report-cards\/:studentId"[\s\S]*?child\.school_id=g\.school_id AND child\.role='student'[\s\S]*?parent_id=\$2 AND g\.student_id=\$3 AND g\.verified=TRUE/.test(api)],
  ['Teacher report cards are limited to students in assigned classes', /app\.get\("\/api\/academic\/report-cards\/:studentId"[\s\S]*?assigned classes/.test(api)],
  ['Exam creation validates real calendar dates and bounded titles', /app\.post\("\/api\/academic\/exams"[\s\S]*?title\.trim\(\)\.length>180[\s\S]*?isValidDate\(startsOn\)[\s\S]*?isValidDate\(endsOn\)/.test(api)],
  ['Authenticated sessions are invalidated when the live account role changes', /SELECT role,session_version FROM users WHERE id=\$1 AND school_id=\$2/.test(fs.readFileSync(new URL('../server/src/auth.js', import.meta.url), 'utf8')) && /current\.rows\[0\]\.role !== req\.user\.role/.test(fs.readFileSync(new URL('../server/src/auth.js', import.meta.url), 'utf8'))],
  ['Teacher profile edits validate safe IDs and restrict updates to same-school teacher accounts', /app\.put\(\"\/api\/academic\/teachers\/:id\",allow\(\"admin\"\)[\s\S]*?Number\.isSafeInteger\(teacherId\)[\s\S]*?role='teacher'/.test(api)],
  ['Teacher profile edits validate employment dates and handle duplicate staff numbers', /app\.put\(\"\/api\/academic\/teachers\/:id\"[\s\S]*?!isValidDate\(b\.employmentDate\)[\s\S]*?e\.code==='23505'[\s\S]*?status\(409\)/.test(api)],
  ['Only school administrators can create student admission records with validated identity fields', /app\.post\(\"\/api\/academic\/admissions\",allow\(\"admin\"\)[\s\S]*?studentEmail\.length>254[\s\S]*?admissionCode\.length>80/.test(api)],
  ['Admission records validate dates and reject unsafe status-update identifiers', /app\.post\(\"\/api\/academic\/admissions\"[\s\S]*?!isValidDate\(admissionDate\)/.test(api) && /app\.patch\(\"\/api\/academic\/admissions\/:id\"[\s\S]*?!Number\.isSafeInteger\(admissionId\)/.test(api)],
  ['Only same-school administrators can create timetable entries', /app\.post\(\"\/api\/operations\/timetable\",allow\(\"admin\"\)/.test(api) && /app\.post\(\"\/api\/operations\/timetable[\s\S]*?classes WHERE id=\$1 AND school_id=\$2/.test(api)],
  ['Timetable writes prevent overlapping class and teacher assignments transactionally', /app\.post\(\"\/api\/operations\/timetable[\s\S]*?BEGIN[\s\S]*?pg_advisory_xact_lock\(74131[\s\S]*?starts_at<\$6 AND ends_at>\$5[\s\S]*?COMMIT[\s\S]*?ROLLBACK/.test(api)],
  ['School class roster counts only enrolled students', /app\.get\("\/api\/classes"[\s\S]*?u\.role='student'/.test(api)],
  ['Parent class list checks linked child school and role', /app\.get\("\/api\/classes"[\s\S]*?child\.school_id=gl\.school_id AND child\.role='student'/.test(api)],
  ['School class creation rejects blank, oversized and duplicate names', /app\.post\("\/api\/classes"[\s\S]*?rawName\.trim\(\)[\s\S]*?LOWER\(name\)=LOWER\(\$2\)[\s\S]*?status\(409\)/.test(api)],
  ['Class creation serializes duplicate-name checks within a school', /app\.post\(\"\/api\/classes\"[\s\S]*?BEGIN[\s\S]*?pg_advisory_xact_lock\(74130,[\s\S]*?LOWER\(name\)=LOWER\(\$2\)[\s\S]*?COMMIT/.test(api)],
  ['Class creation releases its database client after commit or rollback', /app\.post\(\"\/api\/classes\"[\s\S]*?finally\{client\.release\(\);\}/.test(api)],
  ['School user creation rejects unsafe class identifiers and malformed account details', api.includes('if(classId!==null&&!Number.isSafeInteger(classId))')&&api.includes('password.length>200')&&api.includes('email.trim().toLowerCase()')],
  ['Client exposes distinct student, teacher, parent and school workspaces', ['Student','Teacher','Parent','School administrator'].every(x => ui.toLowerCase().includes(x.toLowerCase()))],
  ['Fee creation is restricted to administrators and validates school-owned student IDs and amount precision', /app\.post\(\"\/api\/operations\/fees\",allow\(\"admin\"\)[\s\S]*?Number\.isSafeInteger\(studentKey\)[\s\S]*?users WHERE id=\$1 AND school_id=\$2 AND role='student'/.test(api) && api.includes('Math.round(n*100)!==n*100')],
  ['Fee payment uses a school-scoped row lock and validates safe fee identifiers and payment details', /app\.post\(\"\/api\/operations\/fees\/:id\/record-payment\",allow\(\"admin\"\)[\s\S]*?Number\.isSafeInteger\(feeId\)[\s\S]*?FOR UPDATE/.test(api) && api.includes('typeof reference!=="string"')],
  ['Fee instalment scheduling rejects unsafe fee IDs before opening a transaction', /app\.post\(\"\/api\/finance\/fees\/:id\/installments\",allow\(\"admin\"\)[\s\S]*?Number\.isSafeInteger\(feeId\)[\s\S]*?BEGIN/.test(api)],
  ['Fee payment history validates the fee ID and remains school-scoped', /app\.get\(\"\/api\/finance\/fees\/:id\/payments\",allow\(\"admin\"\)[\s\S]*?Number\.isSafeInteger\(feeId\)[\s\S]*?p\.school_id=\$2/.test(api)],
  ['Finance ledger exposes only same-school student records and school-scoped payment details', api.includes("JOIN users u ON u.id=f.student_id AND u.school_id=f.school_id AND u.role='student'") && api.includes('i.fee_record_id=f.id AND i.school_id=f.school_id') && api.includes('p.fee_record_id=f.id AND p.school_id=f.school_id')],
  ['Legacy school fee ledger also verifies student role and school before displaying a fee', /app\.get\("\/api\/operations\/fees"[\s\S]*?JOIN users u ON u\.id=f\.student_id AND u\.school_id=f\.school_id AND u\.role='student'[\s\S]*?c\.school_id=u\.school_id/.test(api)],
  ['Attendance register class labels are joined within the student school', /app\.get\("\/api\/operations\/attendance"[\s\S]*?LEFT JOIN classes c ON c\.id=u\.class_id AND c\.school_id=u\.school_id/.test(api)],
];
checks.push(
  ['Exam-result reads reject unsafe examination IDs before querying', /app.get\(\"\/api\/academic\/exams\/:id\/results\"[\s\S]*?const examId=Number\(req.params.id\);if\(!Number.isSafeInteger\(examId\)\|\|examId<=0\)/.test(api)],
  ['Parent exam-result reads verify the linked account is a same-school student', /app.get\(\"\/api\/academic\/exams\/:id\/results\"[\s\S]*?JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student'/.test(api)],

  ['Timetable display joins classes and teachers within the timetable school', /app.get\(\"\/api\/operations\/timetable\"[\s\S]*?JOIN classes c ON c.id=t.class_id AND c.school_id=t.school_id LEFT JOIN users u ON u.id=t.teacher_id AND u.school_id=t.school_id/.test(api)],
  ['Student performance reports use same-school class labels', /app.get\(\"\/api\/reports\"[\s\S]*?LEFT JOIN classes c ON c.id=u.class_id AND c.school_id=u.school_id/.test(api)],
  ['Study journey reports verify student, class and material school ownership', /app.get\(\"\/api\/academic\/study-journeys\"[\s\S]*?u.school_id=j.school_id AND u.role='student'[\s\S]*?c.school_id=u.school_id[\s\S]*?m.school_id=j.school_id/.test(api)],
  ['Learning task lists join student and class records within the task school', /app.get\(\"\/api\/learning\/tasks\"[\s\S]*?u.school_id=t.school_id AND u.role='student'[\s\S]*?c.school_id=u.school_id/.test(api)],
  ['Quiz result reports restrict student and class joins to the quiz school', /app.get\(\"\/api\/quiz-results\"[\s\S]*?u.school_id=q.school_id AND u.role='student'[\s\S]*?c.school_id=u.school_id/.test(api)],
  ['Admission records display only same-school student and class details', /app.get\(\"\/api\/academic\/admissions\"[\s\S]*?u.school_id=a.school_id AND u.role='student'[\s\S]*?c.school_id=u.school_id/.test(api)],
  ['Teacher lesson plans join same-school class and teacher accounts', /app.get\(\"\/api\/teacher-tools\/lesson-plans\"[\s\S]*?c.school_id=p.school_id JOIN users u ON u.id=p.teacher_id AND u.school_id=p.school_id/.test(api)]
);
checks.push(
  ['Parent dashboard counts include only verified links to same-school student accounts', /SELECT count\(\*\)::int n FROM guardian_links g JOIN users child ON child.id=g.student_id AND child.school_id=g.school_id AND child.role='student' WHERE g.school_id=\$1 AND g.parent_id=\$2 AND g.verified=TRUE/.test(api)],
  ['Guardian administration list verifies same-school parent and student roles', /app.get\("\/api\/academic\/guardians"[\s\S]*?p.school_id=g.school_id AND p.role='parent' JOIN users s ON s.id=g.student_id AND s.school_id=g.school_id AND s.role='student'/.test(api)],
  ['Parent discovery verifies linked student role and school', /id IN \(SELECT g\.student_id FROM guardian_links g JOIN users child ON child\.id=g\.student_id AND child\.school_id=g\.school_id AND child\.role='student'/.test(api)],
  ['Parent learning visibility joins validate child school and student role', (api.match(/child\.school_id=g\.school_id AND child\.role='student'/g)||[]).length >= 8]
);
checks.push(['Render health check reports database outages as unhealthy HTTP responses', /app.get\(\"\/api\/health\",async\(_req,res\)=>\{[\s\S]*?catch \{[\s\S]*?res\.status\(503\)\.json\(\{ok:false,service:\"Acedia API\",database:\"unavailable\"\}\)/.test(api)]);
let failed = 0;
for (const [label, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`); if (!ok) failed++; }
if (failed) process.exit(1);
console.log(`Role-workflow source audit passed (${checks.length} checks). Static checks only; live role accounts and database workflows remain untested.`);
