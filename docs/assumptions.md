# Open decisions — Smart Interview Coach

Observed 2026-11-23. No product/security decision is silently resolved here.

| ID | Conflict / uncertainty | Evidence | Next validation |
| --- | --- | --- | --- |
| AS-01 | README local-only privacy vs external transcript follow-up | README; `llm_coach.py` | Product/privacy owner confirms disclosure, consent and providers before live use |
| AS-02 | `README.md` / `README-RUN-FRONTEND.md` backend 8000 & host STT 8091 vs Compose backend 8008 & internal STT | Compose; browser defaults; `README-RUN-FRONTEND.md` | Maintainer reconciles run instructions; adapter records observed ports |
| AS-03 | `README-RUN-FRONTEND.md` instructs setting `GEMINI_API_KEY` (kept unused in `config.py`), while `llm_coach.py` & `.env.example` use `LLM_API_KEYS` (note: `config.py` `parents[2] / ".env"` loads root `.env`, matching Compose) | `backend/app/config.py`; `llm_coach.py`; `README-RUN-FRONTEND.md` | Maintainer updates run docs or removes legacy setting |
| AS-04 | `README.md` WebSocket samples omit required envelope (`session_id`, `timestamp_ms`, `data`) and `audio_chunk` metadata; UI V1 `Dashboard.tsx` shows legacy gaze caveat | `README.md`; `docs/api-contract.md`; `websocket.py`; `Dashboard.tsx` | Contract owner reconciles `README.md` examples, aligns V1 if retained, and extends contract tests |
| AS-05 | Production access policy unknown; permissive CORS, no auth, key-fragment/provider logging concerns | main apps; `llm_coach.py` | Security owner reviews before deployment; no secret values in evidence |
| AS-06 | Persistence strategy resolved; commit/distribution remains pending | Documentation is visible under current ignore rules; required skills are selectively force-added | Review the named staged Harness files; do not add archives, captures or generated results |
| AS-07 | Requirement approval, accepted ADRs, CI and full user-study/E2E acceptance unknown | Only ADR template; no CI config found; PDF/spreadsheet not fully reviewed | Owner reviews materials/acceptance responsibility |
| AS-08 | Real Harness grader unavailable | Deny-by-default adapter; NOT_READY manifest | Independently validate project graders and external isolation before real A/B |
