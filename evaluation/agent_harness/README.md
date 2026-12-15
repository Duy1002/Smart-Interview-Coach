# Evaluation Core + Project Adapter

The reusable stdlib-only core is in `core/` (schemas, trust boundaries,
aggregation, blinded review, CLI). The included `adapter.py` **fails closed**:
all real project-specific checks fail until implemented. This is intentional.

From target repo root:

```bash
python -m evaluation.agent_harness.run_eval validate-manifest
python -m evaluation.agent_harness.run_eval smoke-test --quiet
```

Both commands work offline. The 4 smoke trials are **synthetic** and cannot
support a claim that your coding agent is effective.

For real evaluation, replace the example task with a development/pilot task,
write an independent acceptance check and test it against true/false solutions,
then implement `adapter.run_project_check`. Keep trusted grader, manifest and
results outside candidate agent write permissions. Establish actual OS-level
confinement for untrusted code execution; a Git checkout does not provide it.

The E-commerce-Support-Copilot-specific `adapter.py`, pilot task manifest,
trusted SQLite acceptance probes, and `prepare-pilot` wrapper from the source
project are **not included** here. These are project-specific and cannot safely
be assumed for another repository. Adapt only after reviewing the new repo.
