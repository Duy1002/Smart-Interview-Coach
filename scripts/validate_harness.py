"""Small, offline structural harness checker. No project-specific tests are run."""
from __future__ import annotations
import argparse
from pathlib import Path
import re
from validate_skills import validate_skills_directory

REQUIRED = [
    'AGENTS.md',
    'docs/agent/REPO_GUIDE.md',
    'docs/agent/RISK_AND_APPROVAL.md',
    'docs/agent/TASK_PROTOCOL.md',
    'docs/agent/CONTEXT_AND_MEMORY.md',
    'docs/agent/templates/EXECUTION_PLAN.md',
    'docs/agent/templates/SESSION_HANDOFF.md',
    'docs/development/verification.md',
    'docs/agent/AGENT_EVALUATION.md',
]


def check(root: Path) -> tuple[list[str], list[str]]:
    errors, warnings = [], []
    for rel in REQUIRED:
        if not (root/rel).is_file():
            errors.append('missing: ' + rel)
    skill_dir = root/'.agents'/'skills'
    if skill_dir.exists():
        result = validate_skills_directory(skill_dir, repo_root=root)
        errors.extend(result.errors)
    else:
        errors.append('missing: .agents/skills')
    for rel in ('docs/agent/REPO_GUIDE.md', 'docs/development/verification.md'):
        p = root/rel
        if p.is_file() and '[ADAPT]' in p.read_text(encoding='utf8'):
            warnings.append('project adapter needs review: ' + rel)
    if (root/'evaluation'/'agent_harness'/'core').exists():
        if not (root/'evaluation'/'agent_harness'/'run_eval.py').is_file():
            errors.append('missing evaluation wrapper')
    return errors, warnings


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo',type=Path,default=Path(__file__).resolve().parents[1])
    ns = ap.parse_args()
    e,w = check(ns.repo.resolve())
    for x in e: print('ERROR:', x)
    for x in w: print('ADAPT:', x)
    print('HARNESS STRUCTURE', 'OK' if not e else 'FAILED')
    return 1 if e else 0

if __name__ == '__main__':
    raise SystemExit(main())
