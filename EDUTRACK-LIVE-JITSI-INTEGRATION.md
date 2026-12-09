# EduTrack Live — Jitsi Meet integration

## What is included

- Responsive Live Sessions workspace for students, teachers and school administrators.
- Students and other permitted group members can create meetings inside a study group.
- Teachers and administrators can schedule school-wide virtual lessons and consultations.
- Meeting records are scoped to the signed-in school. Group meeting access is checked against group membership on the server.
- Random, unguessable room identifiers are generated on the server.
- The backend issues short-lived HS256 Jitsi JWTs when a secured Jitsi server is configured. Meeting hosts and school administrators receive moderator claims.
- Group members or school users receive in-app notifications when a meeting is scheduled.
- The embedded meeting starts with microphone and camera muted. Recording controls are not exposed in the EduTrack toolbar.
- The Jitsi iframe is cleaned up when the user leaves.

## Important deployment requirement

`meet.jit.si` is used only as a local/development test endpoint. Jitsi's own API page says the public instance is not intended for production applications. Production meeting joins are therefore blocked until a secured Jitsi server is configured.

This integration currently targets a **self-hosted Jitsi Meet server using HS256 JWT authentication**. It does not yet implement Jitsi as a Service (JaaS) signing, which has a different token setup.

## Backend environment variables

Set these on the backend deployment (for example, Render):

```env
JITSI_DOMAIN=meet.yourdomain.example
JITSI_APP_ID=edutrack
JITSI_APP_SECRET=<same-private-secret-configured-on-your-Jitsi-server>
JITSI_APP_AUDIENCE=jitsi
```

Keep `JITSI_APP_SECRET` private. Never put it in the React/Vite environment or commit a real secret to Git.

## Jitsi server configuration

Configure the Jitsi server with JWT authentication and the matching application ID, secret, issuer and audience. Enable the lobby on the Jitsi server if you want a waiting-room experience. The meeting iframe alone cannot enforce a lobby: it must be enabled and tested on the Jitsi host. The security control is included in the meeting toolbar for moderators; the host server must have lobby support enabled. A common Docker deployment configuration includes:

```env
ENABLE_AUTH=1
AUTH_TYPE=jwt
ENABLE_GUESTS=0
JWT_ALLOW_EMPTY=0
JWT_APP_ID=edutrack
JWT_APP_SECRET=<same-private-secret>
JWT_ACCEPTED_ISSUERS=edutrack
JWT_ACCEPTED_AUDIENCES=jitsi
ENABLE_LOBBY=1
```

Use the matching configuration for the exact Jitsi release you deploy and follow the official Jitsi self-hosting documentation. Do not assume lobby availability until it has been tested with a host and a separate attendee account.

## Local development

For local development only, leave `JITSI_APP_ID` and `JITSI_APP_SECRET` empty and set `JITSI_DOMAIN=meet.jit.si` (or leave the default). The app displays a visible test-mode warning. Do not use this mode for real student or school meetings.

## Permission model

- Group meeting: user must be a member of that group; school staff may join to support moderation.
- School-wide lesson or consultation: only a teacher or administrator may create it; signed-in users from that school may join.
- Cancel: meeting host, teacher or administrator.
- Meeting credentials are issued only after the server verifies the user's permission.

## Verification still required before launch

1. Configure the secured Jitsi server and backend secrets.
2. Test two separate student accounts, including a non-member trying to join a group meeting.
3. Test teacher/admin moderator permissions and lobby admission.
4. Test microphone, camera, screen sharing and reconnect behavior on Android and desktop browsers.
5. Test low-bandwidth conditions and confirm no recording feature is enabled unexpectedly.
6. Confirm Jitsi server capacity, firewall, HTTPS, backups and privacy terms for the school deployment.
