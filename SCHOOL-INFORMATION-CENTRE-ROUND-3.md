# Acedia — School Information Centre, Round 3

## Purpose

This release adds a dedicated view-first workspace for teachers and school administrators. It addresses the gap between tools for creating or managing records and the everyday need to simply inspect existing school information.

## Included sections

- **Overview:** a landing page linking to the available information sections and showing the record counts returned to the signed-in account.
- **Timetable:** read-only schedule with day, time, class, subject, teacher and room.
- **Classes & students:** browse available classes and student directory records.
- **Academic reports:** inspect the report rows currently available to the account.
- **Noticeboard:** read school community posts and announcements.
- **Documents:** browse shared learning materials and school resources.
- **School calendar:** view school events and their dates.
- Search/filter controls are available in the data sections.

## Access and data safety

- The new page is exposed in the shared School navigation for administrators and in the teacher role allow-list.
- Students and parents do not receive this staff workspace in their navigation.
- The component is view-only; it introduces no create, update or delete actions and no new API endpoints.
- It reuses the existing authenticated data already loaded by the application.
- Existing API scoping is retained: teacher timetable rows, classes, student directory entries and academic report rows are limited to classes assigned through the timetable or assignments. Administrators retain the existing school-wide views.
- No database schema changes or data migrations were added.

## Verification

- Static source audit expanded to 127 checks.
- JSX parser checks and CSS parser checks performed for the changed frontend files.
- Backend JavaScript syntax check performed.
- ZIP archive integrity checked.

## Limitations

This is source-level verification. A production Vite build, authenticated browser walkthrough, PostgreSQL integration test, and live Render deployment were not performed in this environment. Existing school events, community posts and learning-material endpoints continue to determine which records are available to each signed-in account.
