# Native API Client

Approved direction: lightweight API client, displayed in a resizable split on the right while terminals remain visible.

Use the existing resizable right panel; a toolbar API button switches it from session status to the API client. Closing returns to session status. No terminal or agent is started. Requests run only when Send is clicked.

Provide GET/HEAD/OPTIONS/POST/PUT/PATCH/DELETE, URL, editable Key/Value/Description tables with enabled checkboxes for query parameters and headers, JSON/text/URL-encoded bodies, no auth/Bearer/Basic auth, response status/duration/size, pretty JSON or raw text, and response headers. Preserve duplicate keys, disabled rows and descriptions in saved requests; transmit only enabled rows, without descriptions. Legacy saved JSON objects open as rows. Request editor sections are tabs suitable for the narrow panel. Bound requests to 30 seconds and response previews to 2 MiB; show truncation and leave redirects visible rather than automatically replaying requests.

Requests and local/dev environments are saved separately per project or group. Environment variables use {{name}} in URL, headers, params, body and auth. Missing variables block transmission. Saved collections, including environment values and credentials, are encrypted through the existing OS secret helpers. Payloads travel to the helper through disposable local files, never process arguments; responses are not persisted. No real endpoint is contacted during verification: use local fixture servers.

No collection/cURL import, scripting, OAuth flow, file upload or cookie jar in this version. TLS validation stays enabled. API errors (including HTTP 4xx/5xx) remain inspectable responses.
