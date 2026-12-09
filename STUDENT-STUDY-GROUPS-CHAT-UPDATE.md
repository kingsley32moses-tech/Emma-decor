# Student-led Study Groups & Chat

## What changed
- Students, teachers and administrators can create school-scoped study groups.
- Students can discover groups created by classmates and join or leave them.
- Members get a dedicated group conversation with discussion, question and study-note message types.
- Members can paste notes into the chat and attach an optional title plus an HTTP(S) link to a PDF, article, video or other learning resource.
- Group messages are visible only to members; the API checks school membership and group membership on every read and write.
- Responsive discovery cards, search, group overview and chat composer are included.

## Database
Adds `study_group_messages` and an index through the existing database initialization path. Existing school groups and memberships are retained.

## Important scope
This is a persisted group chat that refreshes the active conversation every eight seconds; it is not a websocket/live-presence service. Resource sharing is by link and pasted note text; binary file uploads and live video/audio are not included.
