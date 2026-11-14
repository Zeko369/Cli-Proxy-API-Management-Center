# CPA management integration

This fork is based on the deployed v1.26.7 UI. Build with
`VERSION=1.26.7-cpa.1 bun run build`; the single output is `dist/index.html`.

Client key names come from CPA Key Billing's management extension when installed.
The UI identifies keys using the host caller-scope SHA-256 digest, not list order or
masked key text. Name edits update the plugin's canonical label, shared by billing
and other browsers. Without the plugin, the original browser-local names remain
available. Keys are still stored as strings in native v8 configuration.

Installed, backend-hosted plugin pages can request the current management session
using `cliproxy-plugin-session-request` with their `pluginId`. The shell checks the
iframe window, origin, registered identity and active connection, then sends a
`cliproxy-plugin-session` response containing `pluginId`, `apiBase` and the
in-memory `managementKey`. The resource URL receives only `parent_origin`; no
credential is put in the URL. External menu URLs never receive the credential.
The shell also propagates credential changes and logout. This is a trusted plugin
interface, not an authentication bypass: API requests still require bearer auth.

The reset-manager v0.2.1 companion consumes that session and sends direct bookmarks
through management login. Manual login now preserves the requested route. Plugin
frames sit below the global toolbar, preventing their controls from overlapping
Logout. Backend plugin paths are preserved exactly; native application endpoints
continue to use the v8 Management API.

Validation: `bun run verify`, plus desktop and 390px browser checks for shared key
labels, rename persistence, session handoff, rejection of foreign messages,
logout, direct bookmarks, refresh and layout. No real reset or production key
mutation is needed for these checks.
