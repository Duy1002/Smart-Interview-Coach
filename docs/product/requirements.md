# Requirements evidence index — Smart Interview Coach

This index reuses existing sources; it does not approve new requirements or
replace README, the course specification or API contract. Formal acceptance
ownership/status is unknown. IDs below are navigation labels introduced here.

| ID | Existing goal / invariant | Source | Candidate acceptance evidence | Status |
| --- | --- | --- | --- | --- |
| SIC-01 | Practice with audio, vision and final feedback; A suppresses live alerts, B allows them | [README](../../README.md); `backend/app/core/alert_engine.py` | Alert tests; manual A/B workflow | Documented goal; implementation observed |
| SIC-02 | Quiet alerts: default 15 s cooldown, cap 3 per 300 s | README; `backend/app/config.py` | Alert/sliding-window tests | Documented goal; configurable implementation observed |
| SIC-03 | No raw media retention, emotion/personality inference or recruitment scoring | README privacy/ethics | Capture/STT/logging/storage inspection; privacy review | Documented goal; external transcript path needs review |
| SIC-04 | Audio-time alignment, revision replacement and missing-data distinction | `docs/evidence/hci-review/N16-N18-design-notes.md`; `session_manager.py` | N16/N18, incremental STT and rolling WPM tests | Observed code/tests; approval unknown |
| SIC-05 | Session identity, timestamps, audio metadata and final summary | [API contract](../api-contract.md); browser hook/backend WebSocket | Mocked WebSocket tests and workflow checks | Documented contract; coverage incomplete |

The course PDF (`docs/lectures/Human_computer_interaction.pdf`) and
`docs/lectures/smart_interview_coach_HCI_tasks_v3_lich_cu_22-09.xlsx` remain
local gitignored source materials (alongside `docs/evidence/`); their full
contents/approval history were not verified here. Resolve conflicts with the
owner; do not treat this index as a new spec.
