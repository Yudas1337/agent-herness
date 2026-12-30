# Named sidebar groups

User scope: retain per-repository project/worker behavior; allow a manually named
sidebar group such as Airpay containing existing repositories. Root-folder
discovery and cross-repository execution changes are outside this request.

- [x] Add backward-compatible SQLite group metadata and transactional create,
  rename, membership, ungroup and remove operations. Preserve repo/worker/task data.
- [x] Add sidebar group headers, collapse state, group editor and repo group picker
  in English/Indonesian, keeping project names as user data.
- [x] Verify persistence, atomic changes, existing task execution invariants,
  native rendering/forms, and scoped independent review.
- [x] Update English README/screenshots, commit and scan history; publish under
  the user's existing authorization after any necessary account login.

Final publication decision: user explicitly deferred pushing this feature and
chose to use the local version first. Local implementation and checks are
complete; the pending login/push process was stopped. Resume publication only
when requested.

Use the existing executing-plans workflow and docs/progress.md ledger. Never
start the production core from the restricted coding context; native checks
must use the isolated preview app home and core session.
