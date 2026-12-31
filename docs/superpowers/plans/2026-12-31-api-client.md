# API Client Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Send and save HTTP requests from the resizable right panel beside Herdr terminals.

**Architecture:** Existing desk right panel hosts a native tabbed editor. A Node helper consumes disposable input files, sends bounded HTTP(S) requests, and maintains encrypted collections in a separate workspace-local SQLite database.

**Tech Stack:** Existing gpui-kit/gpui-base, Node built-ins and OS secret helpers; no new dependencies.

**Spec:** ../specs/2026-12-31-api-client.md

## Global Constraints

- Preserve existing dirty changes and production sessions.
- No real remote requests in tests; no credentials in argv, logs, shared state or plaintext saved collections.
- Keep TLS validation enabled; timeout 30 seconds, response preview 2 MiB.
- Provide English/Indonesian labels. Use isolated native preview for visual verification.

## Review Focus

- Missing environment variables must fail before a request is sent.
- JSON/body/header validation and oversized/binary responses must not hang or crash the UI.
- Scope switches must not mix collections or environment values.
- A closing panel must not interrupt disposable input cleanup.
- HTTP failures remain visible, while transport failures never echo secrets.

### Task 1: Request engine and encrypted persistence

Files: create scripts/http-client.mjs, scripts/http-client-cli.mjs, tests/http-client.test.mjs.

Interfaces: prepareRequest(request, variables), sendRequest(request, variables, options), ApiCollections(file, crypto).read/saveRequest/deleteRequest/saveEnvironment(scope,...), consumeHttpInput(file,directory).

- [ ] Write and observe failing local HTTP server tests for methods/params/auth/bodies, missing variables, timeouts, truncation, redirects and errors.
- [ ] Implement validated request construction, bounded transport and sanitized failures.
- [ ] Write and observe failing tests for encrypted persistence, scope isolation, updates/deletion, invalid inputs and disposable file consumption.
- [ ] Implement collections and CLI helper; run focused tests.

### Task 2: Native editor and right-panel integration

Files: create config/mods/desk/api-client.js; modify main.js, navigation.js, mod.json, i18n-core.js, preview.mjs and tests/native-views.test.mjs.

Interfaces: initApiClient(view,cx), apiClient(view,cx), openApiClient(); editor actions call http-client-cli.mjs using a temporary input file.

- [ ] Write and observe failing view tests for toolbar activation, editor controls, scope switching and send/save payloads.
- [ ] Implement right-panel switch, tabbed request/response editors, collection/environment controls and helper bridge.
- [ ] Add preview fixture integration, run focused tests and native checker, inspect native screenshots at narrow width.

### Task 3: Verification and handoff

Files: update README.md and docs/verification.md.

- [ ] Run complete Node suite and native checks; resolve failures introduced by this feature.
- [ ] Review changes for the five listed failure modes; record limits and usage.
- [ ] Leave changes local and reviewable; do not push or publish.

Execution ruling: user already selected the proposed lightweight scope and requested the right split; proceed in this session. Work in the current checkout to hot reload the user's installed personal mod, on feat/api-client-right-panel, preserving existing changes. Do not commit unrelated changes.

## Execution record

- Task 1 complete: local HTTP server tests and encrypted collection/disposable-input tests passed after observing missing implementations fail. TLS remains verified and redirects are not followed.
- Task 2 complete: native EN/ID rendering and request bridge tests passed; initial empty snapshots now select a scope when projects arrive. Existing right-panel view keeps async tasks alive when closed and remains open when selecting another agent.
- Fresh read-only reviewer reported two Important findings (nondefault profile helper missing, binary output expansion) and a minor compression issue. Added failing regressions, then fixed wrappers, bounded binary detection and bounded gzip/deflate/Brotli decoding, including HEAD behavior. No other review findings were declined except actual desktop OS secret access and native visual interaction; the latter was verified independently in the isolated preview.
- Task 3 complete: `node --test tests/*.test.mjs` passed 199/199 with exit 0; native mod check passed, isolated status errors were empty, and split/response screenshot was inspected. Full test log: ignored `.preview/api-client-final-tests.log`.
- Ruling: profile preparation also writes a pinned API helper wrapper, because API collections must follow the selected workspace profile. No schema changes to the main desk database.
- Ruling: decoded binary previews show a marker and response size, preserving the native output bound. Compressed text uses Node built-in decoders and the same 2 MiB decompressed limit.
- Changes remain local and uncommitted for review. The production core, model sessions and remote project endpoints were not used for verification.
