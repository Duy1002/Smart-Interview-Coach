# Skills & Automation (Reusable Core)

All three skills are on-demand procedures, not universally mandatory steps:

| Skill | Intended trigger | Non-trigger |
| --- | --- | --- |
| `repo-onboarding` | Unfamiliar repository orientation | Simple symbol lookup |
| `task-resume` | Continue a task from plan or handoff | New unrelated work |
| `change-impact-analysis` | Pre-edit cross-boundary impact review | Tiny independent typo fix |

Skills live at `.agents/skills/<name>/SKILL.md` and are validated with
`python scripts/validate_skills.py`. The validator is stdlib-only and accepts a
restricted YAML subset, not every valid YAML syntax. If adding advanced YAML,
replace the parser with a proper YAML implementation.

Skill discovery/implicit activation differs across agent runtimes. Validate in
a **new session** using one positive and one negative prompt; do not claim
activation because a test merely matches keywords. No hooks/subagents are
installed by default: their formats, permissions and reliability are
runtime-dependent and must be separately assessed.

Agent prompts and Markdown are guidance, **not runtime security enforcement**.
