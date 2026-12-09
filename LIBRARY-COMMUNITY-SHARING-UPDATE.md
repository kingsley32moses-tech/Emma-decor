# EduTrack Library and Community Sharing Update

This is a targeted additive update to the supplied EduTrack source. It preserves the existing React/Vite and Express/PostgreSQL architecture and existing materials records.

## Added library spaces
- My Library: personal uploads plus resources saved by reference from other libraries.
- School Library: approved materials shared within the signed-in user's school.
- Public Library: approved resources shared across EduTrack.
- Community Learning: the public subset contributed by student accounts.

## Sharing and safeguards
- Uploaders choose Private, My school, or Public visibility (staff can also target a class).
- Student resources shared beyond the student's private library start in Pending Review.
- School administrators can approve or reject pending student contributions from Learning Materials.
- Owners can change visibility or delete their own uploads.
- Saving a resource creates a personal library reference; it does not duplicate or transfer the original file.
- Users can report other users’ accessible resources; school administrators can review reports and remove reported school-owned resources from shared circulation.
- File viewing, thumbnails, downloads and saving use the same owner/public/school/class access rules.
- Existing material rows receive `approved` as the default moderation state, so current records are not hidden by the new moderation workflow.

## Database migration
`db.js` adds moderation metadata and the `material_saves` table with `CREATE/ALTER ... IF NOT EXISTS`. No existing materials, user records, files or school data are deleted.

## Verification status
- Express server and database JavaScript syntax: passed.
- React JSX syntax parse: passed.
- Production Vite build: not run because dependency installation timed out in this environment.
- Live PostgreSQL migration, multi-account privacy checks, upload/open/download and mobile browser tests: pending deployment/test accounts.
