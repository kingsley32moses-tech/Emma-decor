# Acedia Advanced Multi-Source Course Studio

## Teacher authoring workflow
- Teachers explicitly choose between building a course from school documents and creating a teacher-authored outline.
- Document mode supports selecting and combining up to five approved school library documents.
- The teacher supplies a course topic/focus before extraction; extracted sections are suggested based on matching terms and remain editable/reviewable.
- Teachers can select/deselect sections, match against the topic, rename/reorder lessons, and edit extracted lesson text before publishing.
- Each lesson carries source-document attribution in its saved content. The course stores all selected material IDs in an additive JSONB column, plus the declared course topic.
- The review stage includes an animated learning-journey preview so teachers can inspect the sequence before publishing.
- Styling uses the existing navy/blue/white identity and respects `prefers-reduced-motion`.

## Backend and data safety
- Added additive `source_material_ids` and `course_topic` columns to `learning_courses`; existing `source_material_id` remains populated with the primary source for compatibility.
- Course creation validates every selected source belongs to the current school and is approved.
- Existing class-assignment permission check and transactional course/lesson inserts remain in place.
- Maximum five source documents and existing 1–40 lesson limit are enforced.
- Existing course records, lesson plans, users and materials are not deleted or rewritten.

## Verification
- `node --check server/src/index.js`: passed.
- Source audit: 204 static checks passed.
- Role workflow audit: 67 static checks passed.
- Regression tests: 21/21 passed, including multi-source/topic/course-content checks.
- Production Vite build and browser/device integration tests were not run because dependencies are not installed in this working copy.
