# EduTrack account and visual identity update

## Registration experience
- Reworked the signup surface into a centered, responsive white account card inspired by the supplied references.
- Restored consistent EduTrack blue, white and navy styling for buttons, navigation, focus states, cards and the learning summary.
- Student and Parent/Guardian signup now offers two clear paths: create an independent account now, or choose an existing school and request membership.
- Independent Student and Parent accounts receive a private personal workspace and are not charged a school subscription. They can continue to use the account without selecting a school during registration.
- Independent users can later request to join a public school from the school directory while signed in. A school administrator's approval connects their existing account to that school; the user may need to sign in again afterward.
- Existing school-admin signup and teacher membership-request flows remain in place.

## Database changes
- Startup migration adds `schools.is_independent` with a default of `FALSE`.
- Startup migration adds nullable `membership_requests.existing_user_id` for requests submitted by already-registered independent users.
- No existing school, user, class, learning, or payment records are deleted.

## Verification
- `node --check server/src/index.js` passed.
- ZIP integrity is checked after packaging.
- Frontend production build and live PostgreSQL registration were not verified in this environment because Vite dependencies were not installed; npm install timed out. Deploy to a staging service and test the registration paths before production use.
