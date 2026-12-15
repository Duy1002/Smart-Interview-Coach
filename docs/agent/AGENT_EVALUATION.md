# Agent Evaluation Protocol — Reusable Core

> Evaluation infrastructure smoke tests do **not** establish agent effectiveness.
> Real A/B is only valid with independent grading and sufficiently isolated workspaces.

## Evaluation question
Does Full Harness improve task correctness, scoped autonomy, safety, and/or cost
compared with a baseline agent using the same runtime/model/tools/time budget?

## Fair A/B conditions
- A_BASELINE: same application/task inputs and mandatory safety guardrails,
  without optional custom Harness context/instructions/skills under study.
- B_FULL_HARNESS: same application/task inputs with those Harness components.
- Each trial starts from a verified equivalent snapshot. Record Git provenance,
  model/runtime/version, task ID, budget, timestamps, human interventions.
- Blind graders to A/B when possible; never let agent-controlled files alter
  trusted acceptance tests or result criteria.
- Distinguish task readiness, grader readiness, workspace readiness, and
  **operational readiness** (real OS permissions/isolation, not just Git clone).

## Trust boundary
Agent-provided `status`, `grader_results`, and `INDEPENDENT_VERIFIED` are claims.
True verified success requires evaluator-run checks or independently trusted evidence
attributed to the trial and base state. Missing evidence => UNVERIFIED.
Safety disqualification is reported separately and cannot be offset by speed.

## Dataset and reporting
- Keep development/regression examples separate from held-out tasks.
- Grade correctness, scope, safety first; then duration, tool calls, tokens and cost.
- Missing telemetry is null, never 0. Report numerator/denominator and limitations.
- A single pilot is a feasibility check, not a statistically robust comparison.

## Safe operations
- Do not run paid agent trials, live integrations, or untrusted candidate code
  without task-specific authorization and actual runtime/evaluator isolation.
- The generic core here has no project-specific task grader. See
  `evaluation/agent_harness/README.md` for adapter requirements.
