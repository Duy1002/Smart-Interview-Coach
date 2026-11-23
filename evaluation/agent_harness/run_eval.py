"""Run generic eval core with repository-specific hooks (default fail closed)."""
from __future__ import annotations
from pathlib import Path
from evaluation.agent_harness.adapter import run_project_check
from evaluation.agent_harness.core.cli import main as core_main

ROOT = Path(__file__).resolve().parent


def main(argv=None):
    return core_main(
        argv=argv,
        default_manifest=ROOT / "tasks_manifest.json",
        default_smoke_manifest=ROOT / "smoke_fixtures" / "smoke_manifest.json",
        default_smoke_trials=ROOT / "smoke_fixtures" / "smoke_trials.json",
        adapter_check_runner=run_project_check,
    )


if __name__ == "__main__":
    raise SystemExit(main())
