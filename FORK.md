# CPA management integration

This fork integrates the upstream v1.29.9 UI. Build with Bun 1.4.3 using
`VERSION=1.29.9-cpa.1 bun run build`. The single output is `dist/index.html`.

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

The reset-manager companion consumes that session and sends direct bookmarks
through management login. Upstream login now preserves the route and query. Plugin
frames sit below the global toolbar, preventing their controls from overlapping
Logout. Backend plugin paths are preserved exactly; native application endpoints
continue to use the v8 Management API.

Validation: `bun run verify`, plus desktop and 390px browser checks for shared key
labels, rename persistence, session handoff, rejection of foreign messages,
logout, direct bookmarks, refresh and layout. No real reset or production key
mutation is needed for these checks.

## Native key routing

The Config Panel edits `routing.key-credentials.allow` on servers with the native
key policy enabled. Account choices come from the billing credential directory.
The editor stages changes alongside client keys in the existing configuration
draft. Save the configuration to activate them. An unassigned key cannot use any
account. Renaming a key still updates the shared billing label immediately.
