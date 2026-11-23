"""Project-specific evaluation adapter — safe deny-by-default starting point.

Never claim a task passed before implementing and running independent checks.
Keep evaluator-owned graders outside agent-writable workspaces.
"""
from pathlib import Path
from evaluation.agent_harness.core.graders import DeterministicCheckOutcome


def run_project_check(check_id: str, workspace_root: Path) -> DeterministicCheckOutcome:
    return DeterministicCheckOutcome(
        check_id=check_id, passed=False,
        summary="ADAPTATION_REQUIRED: no trusted project grader is installed",
    )
