# Acedia Live Meeting Design — Round 17

## Scope
Refined the existing Jitsi meeting overlay only. The Jitsi External API integration, meeting room identifiers, JWT handoff, permissions policy, and meeting scheduling/data flows remain unchanged.

## UI changes
- Rebuilt the meeting header as a responsive three-part bar with Acedia branding, meeting title, connection state, private-room indicator, and a clear leave action.
- Added a focused virtual-classroom heading and room label above the video stage.
- Reworked the stage into a contained, high-contrast video area with a clearer loading state and connection guidance.
- Added a concise safety reminder below the stage.
- Reorganised the footer into readable capability hints for microphone, camera, screen sharing, chat, and raise-hand controls.
- Added responsive layouts for tablet and narrow mobile screens, safe-area padding, hover/focus affordances, and reduced-motion support.
- Improved connection/error messaging while retaining the existing separate-window fallback.

## Behaviour preserved
- Public Jitsi test mode warning remains visible when applicable.
- Existing configured Jitsi domain, room name, JWT, display name, and iframe API are retained.
- Microphone and camera still start muted/off.
- Existing meeting toolbar controls remain available inside Jitsi.
- Leave action still hangs up and closes the meeting overlay.

## Verification
- JSX transpilation: 0 diagnostics using the installed TypeScript transpiler.
- Project static source audit: 148 checks passed.
- Production Vite build and live browser/Jitsi call test were not run because project dependencies are not installed in this environment and no live meeting was started.
