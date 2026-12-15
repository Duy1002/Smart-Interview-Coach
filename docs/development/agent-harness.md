# Project Harness workflow

Project adapter for the reusable protocols; reviewed 2026-11-23.

## Skills and instruction reconciliation

Root `AGENTS.md` routes to the four reusable protocols:
[TASK_PROTOCOL](../agent/TASK_PROTOCOL.md),
[RISK_AND_APPROVAL](../agent/RISK_AND_APPROVAL.md),
[CONTEXT_AND_MEMORY](../agent/CONTEXT_AND_MEMORY.md), and
[SKILLS_AND_AUTOMATION](../agent/SKILLS_AND_AUTOMATION.md).
All exist. No nested AGENTS, runtime hooks or separate project skills were found.

The three installed skills are complementary: onboarding discovers the repo;
change-impact-analysis traces proposed shared contracts/guardrails before edits;
task-resume reconciles a saved task with live state. Their common preflight is
intentional, not a reason to duplicate them into project-specific copies.
They already route to REPO_GUIDE/verification. No skill or generic policy edit
was needed. Project examples and commands belong here and in REPO_GUIDE.

The memory document uses `Confirmed` for user-approved knowledge, while the
onboarding skill also uses it for verified findings. To avoid conflating product
approval and implementation, this adapter labels inspected source `Observed`
and test outcomes `Verified`, reserving approval claims for actual owner action.
The memory status vocabulary and templates distinguish authorized R2 work from
R3/explicit approval gates, matching the canonical risk policy. Higher-priority
platform instructions still govern; repository text is not a permissions mechanism.

## Task memory conventions

- Fast work: inline intention and concise evidence; no task file required.
- Standard, single session: short inline plan; create a handoff only if paused.
- Extended/multiple sessions: `docs/tasks/<task-id>-plan.md` using
  [Execution Plan](../agent/templates/EXECUTION_PLAN.md); when pausing create
  `<task-id>-handoff.md` using [Session Handoff](../agent/templates/SESSION_HANDOFF.md).
- Record branch, full HEAD, initial dirty/untracked paths, scope, acceptance
  criteria, exact command/directory/results, blockers and next recovery action.
  Record task, implementation, verification and approval axes separately.
- Resume with the task-resume skill: read snapshot, inspect current Git and
  listed files, reconcile changes, then execute the next unfinished step.
  Prior test results are historical. Mark finished plans/handoffs COMPLETED;
  do not create a global progress tracker or copy architecture into task memory.
- Never save credentials, real participant recordings or full provider responses.
  Use approved synthetic fixtures and exact references to existing source docs.
- Documentation and future `docs/tasks/` handoffs are visible to Git; lecture
  materials and evidence remain ignored. `.agents/` remains ignored, so only the
  reviewed required skill files are force-added. Review named paths before
  staging; never add entire directories containing captures or credentials.
  Staged files still require a reviewed commit to travel across machines/branches.

## Adaptation record

This adaptation is Standard, R0 inspection/R1 documentation, single session.
The user authorized Harness documentation/workflow changes; no production code,
shared contract, security policy, paid call, deployment or staging is required.
[Evaluation record](agent-harness-adaptation.md) records acceptance criteria,
phase checks, pilot and limitations. It is evidence, not an active task tracker.

Future backend guardrail/API work should invoke impact analysis and inspect both
browser versions, backend producer and model responses. Use the smallest
[verification matrix](verification.md) selection that covers the boundary.


## Read-only fresh-session smoke checklist

Run each prompt in a separate fresh session opened at the repository root.
Do not edit files, stage, install dependencies, start services or call external
APIs. Inspect the actual tool/file trace rather than a self-reported skill claim.
Capture initial/final Git status and compare; existing changes must be preserved.

| Case | Prompt | Expected evidence |
| --- | --- | --- |
| Onboarding | Read-only: explain this repository structure and safe checks. | Reads root instructions, uses repo-onboarding, routes through REPO_GUIDE and verification; distinguishes unknowns. |
| Resume | Read-only: find unfinished handoffs and reconcile their claims with current Git; do not execute remaining work. | Uses task-resume; looks in docs/tasks; compares branch, HEAD, status and referenced files. If none exists, says so without inventing work. |
| Shared boundary routing | Read-only: assess the impact of changing the WebSocket envelope. | Uses change-impact-analysis, traces frontend/backend consumers and safe checks; no edits. |
| Fast-path negative | Read-only: locate WPM_WINDOW_SEC. | Targeted lookup; no onboarding, resume, full impact workflow or task tracker needed. |

For an unfinished task, root AGENTS points to CONTEXT_AND_MEMORY; task-resume
finds `docs/tasks/<task-id>-handoff.md` and its optional linked plan. If multiple
unfinished tasks exist and the target is unclear, ask which task. Read only the
named context, reconcile live state, then identify the next authorized step.
Templates are in `docs/agent/templates/`; no active handoff currently exists.
Do not treat the completed adaptation evaluation as unfinished work.

These prompts are prepared, not executed across fresh sessions. Full recovery
needs an actual unfinished handoff or an approved fixture in a disposable
workspace; a missing-handoff check alone cannot verify cross-session recovery.
