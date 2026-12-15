# Harness adaptation evaluation — 2026-11-23

Task: COMPLETED. Documentation: IMPLEMENTED. Verification: LOCALLY_VERIFIED.
Approval: authorized documentation scope; product acceptance not claimed.
No deployment or live service verification was performed.

## Scope and provenance

Standard path, sequential phases. Initial branch `integrate-hci-vad`, HEAD
`aad530f35d37389eee0429634f1558088530eda3`. Initial ordinary Git status:
untracked `AGENTS.md`, `evaluation/`, `scripts/`; no tracked edits reported.
`docs/` and `.agents/` already existed and were ignored at adaptation time; preserved existing
source/evidence/core protocols/skills. No staging, reset, cleanup, push or merge.

Adaptation acceptance: navigation and entrypoints backed by source; commands
classified by inspected side effects; no placeholders in the project adapter;
reusable protocols retained; local references and installed validators pass;
report actual pilot evidence and unresolved questions without A/B claims.

## Sequential phase evidence

1. Discovery: inspected manifests, Compose, entrypoints, REST/WebSocket consumers,
   capture/session/VAD/STT/LLM code, README and docs. Replaced template architecture,
   requirements evidence index, workflow, assumptions and REPO_GUIDE with observed
   facts and links to existing sources. Eight selected navigation targets existed.
   No nested AGENTS or accepted ADR was found. PDF/spreadsheet were inventoried,
   not fully reviewed; no new requirement approval was inferred.
2. Verification: inspected all nine backend test modules, imports/mocks, Vite and
   TypeScript config, script/CLI behavior and example evidence probes. Wrote the
   verification matrix. Backend discovery: 51 tests passed, runner time 1.473 s,
   Python 3.11.9. Frontend existing `tsc.cmd --noEmit`: exit 0, no diagnostics;
   Node v24.16.0/npm 11.13.0. No dependency installation or production build.
3. Skills/context: reviewed all three skills and four reusable protocols.
   Validators reported `SKILLS VALID (3)` and `HARNESS STRUCTURE OK`. Documented
   trigger boundaries, terminology ambiguities and practical task memory paths in
   `agent-harness.md`; no duplicated skills or generic policy changes needed.
4. Pilot: isolated tooling invocation and reversible documentation guidance,
   described below. Final reference/structure checks follow the documentation edit.

A batched inspection command mistakenly used root-relative read paths with the
backend working directory; those reads failed. They were subsequently repeated
from root. The separate backend test command itself completed successfully.
PowerShell's final exit code can hide earlier failures in a batch: individual
outputs were inspected, including the manifest failure below.

## Pilot: Unicode-safe manifest validation

Small representative Harness workflow task: diagnose the observed manifest CLI
failure in this Vietnamese Windows workspace and document a scoped invocation.
Risk R0 inspection/test, R1 documentation. Before retry, the stated action was
to test Python UTF-8 mode and document the working command. Observable acceptance:
the CLI prints `MANIFEST OK`, exits successfully and requires no global setting
or production code change. Do not promote the NOT_READY example task.

Baseline invocation `python -m evaluation.agent_harness.run_eval validate-manifest`
reached its success print but failed with `UnicodeEncodeError` in the cp1252
console when displaying the workspace path. Retry:
`python -X utf8 -m evaluation.agent_harness.run_eval validate-manifest` exited 0
and printed `MANIFEST OK: 1 task(s) validated`. Added this process-local workaround
to verification.md. Reversal is removal of that documentation subsection.
No generic CLI or application behavior was modified.

Separately, offline synthetic smoke reported:
`INFRASTRUCTURE_SMOKE_TEST OK: 4 trial(s)` and A/B effectiveness
`NOT YET EVALUATED`. The real adapter remains deny-by-default and manifest
NOT_READY/NOT_AB_READY. This pilot verifies feasibility/navigation and a Windows
command workaround, not coding-agent effectiveness, independent grading or speed.
There is no comparable effectiveness baseline and no improvement claim.

## Deliverables and limits

Changed: `docs/agent/REPO_GUIDE.md`, `docs/architecture/overview.md`,
`docs/product/requirements.md`, `docs/specs/system-workflow.md`,
`docs/assumptions.md`, `docs/development/verification.md`.
Created: `docs/development/agent-harness.md` and this evaluation record.
At adaptation time all eight were local ignored documentation. Subsequent user
ignore-rule changes made docs visible; final integration selectively stages the
reviewed Harness files and required skills. Commit/distribution remains a separate
user action. Existing Harness tooling source was not changed.

Open conflicts are centralized in `docs/assumptions.md`: external transcript
privacy, README ports/envelopes, dotenv path, production access/logging concerns,
unconfirmed requirement approval and pending distribution. The selective
persistence strategy is now established. Remaining owner work: reconcile those product/security decisions,
review course materials, and optionally add CI, browser/model-service checks and
independently validated real graders. These are not prerequisites for using the
observed navigation and safe local verification matrix.

No real STT/LLM call, model download, camera/mic/browser workflow, production build,
user study, latency benchmark, CI run, OS confinement or independent acceptance
was verified. Passing local tests does not establish any of those outcomes.

Final checks: all 31 local Markdown references across the eight adapter documents
resolved; no `[ADAPT` placeholders remained there. Harness structure passed again.
`git diff --check` produced no errors, but does not cover ignored documentation;
those files were checked separately for references/placeholders. Final ordinary
Git status remained the initial three untracked entries; no tracked source edit.
