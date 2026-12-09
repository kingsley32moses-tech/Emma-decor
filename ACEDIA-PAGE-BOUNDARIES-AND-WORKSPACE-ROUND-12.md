# Acedia / EduTrack — Page Boundaries & Dedicated Workspaces (Round 12)

## Goal
Keep the existing application shell, role navigation, brand system and working API flows intact while moving substantial workflows into focused, purpose-built workspaces. A feature can have its own layout without redesigning the entire application.

## Implemented in this round

### Study Groups and Group Chat are now separate experiences
- `Groups` is the discovery and management page: users can search, create and join groups.
- `Group Chat` is a dedicated workspace opened after a user creates, joins or opens a group.
- The chat workspace has its own heading, conversation area, message composer and group meeting action.
- Back navigation returns users to the group directory; the existing app shell and sidebar remain in place.
- Group chat remains connected to the existing `/community/groups/:id/messages` API. No database schema or API changes were required.
- The Groups navigation item remains highlighted while a user is inside Group Chat.
- Responsive styling is included for mobile and desktop.

## Additional page-boundary candidates identified for the next pass
These are review findings, not claims that the workflows are broken. They should be assessed before implementation so that each split preserves the existing state and API behavior.

1. **Quiz attempt workspace** — the student quiz-taking experience currently replaces the quiz list inside the same page component. A focused assessment workspace with a clear return-to-quizzes action would better separate browsing from taking an assessment.
2. **Live-session scheduling** — the scheduling form and upcoming-session directory share one page. Consider separating `Schedule a session` from `Upcoming sessions`, while retaining the current role and class restrictions.
3. **School event creation** — event creation fields are embedded above the event list. Consider a dedicated event editor/workspace, leaving the calendar/list focused on browsing events.
4. **Learning-material reader** — opening a resource currently uses the app's viewer overlay. Review whether long-form reading should open a dedicated reader workspace with its own navigation and reading controls.
5. **Direct messages** — the Messages page is already a dedicated feature, but its contact list and selected conversation share a split layout. Review a focused conversation view for small screens without changing the desktop inbox pattern.

## Deliberately kept in place
- The School Community composer remains beside the feed because creating and reviewing posts are tightly related actions.
- Group creation remains in the Groups directory because it is a short setup action, not the ongoing conversation itself.
- The global sidebar, top bar, account controls and role-based navigation remain unchanged.

## Validation
- Static source audit: **148 checks passed**.
- Production build: **not run**. Dependency installation did not complete in the available environment, so this round must still be built and smoke-tested after dependencies are installed.
- Database/API migrations: none added for this page-structure change.
