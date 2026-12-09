# EduTrack public experience and onboarding update

## Routes
- `/` — public marketing homepage
- `/get-started` — guided four-stage registration
- `/sign-in` — separate login experience
- `/schools` — public school directory

## Registration flow
1. Choose School administrator, Teacher or staff, Student, or Parent or guardian.
2. Complete questions relevant to the selected role. School administrators provide school profile details; other roles select an existing school and provide the information needed for their membership request.
3. Enter personal account credentials.
4. Review the information and submit.

## Existing backend preserved
The update uses the existing registration, membership application, and login API endpoints. It does not introduce a new database schema or change school approval rules, authentication, subscriptions, or workspace permissions.

## Verification status
- `node --check server/src/index.js`: passed.
- Source-level checks for the four-step flow and existing API routes: passed.
- Frontend production build: not verified; npm dependency installation timed out in this environment.
- Live PostgreSQL registration and Render deployment: not verified. The existing database setup error shown in the user's screenshot still needs to be diagnosed against the deployed database and environment; this frontend update does not claim to fix that infrastructure issue.
