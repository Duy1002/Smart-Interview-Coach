# Open decisions — Smart Interview Coach

Observed 2026-11-23. No product/security decision is silently resolved here.

| ID | Conflict / uncertainty | Evidence | Next validation |
| --- | --- | --- | --- |
| AS-01 | README local-only privacy vs external transcript follow-up | README; `llm_coach.py` | Product/privacy owner confirms disclosure, consent and providers before live use |
| AS-02 | Compose exposes backend `8008:8000` and keeps STT `8091` internal; direct local Uvicorn can use `8008` or `8000` with `VITE_*` overrides | Compose; browser defaults; `README.md`; `README-RUN-FRONTEND.md` | Reconciled in `README.md` and `README-RUN-FRONTEND.md`; verify live Compose/local startup separately |
| AS-03 | `config.py` keeps unused `GEMINI_API_KEY` env field for backward compatibility while `llm_coach.py` & `.env.example` use `LLM_API_KEYS` | `backend/app/config.py`; `llm_coach.py`; `.env.example` | Run docs updated to `LLM_API_KEYS`; maintainer decides if legacy `gemini_api_key` field should be removed |
| AS-04 | UI V1 `Dashboard.tsx` still shows legacy gaze caveat compared to V2 `data_completeness` handling (`README.md` WebSocket examples reconciled with `docs/api-contract.md`) | `README.md`; `docs/api-contract.md`; `websocket.py`; `Dashboard.tsx` | Contract owner aligns V1 `Dashboard.tsx` if retained and extends contract tests |
| AS-05 | Production access policy unknown; permissive CORS, no auth, key-fragment/provider logging concerns | main apps; `llm_coach.py` | Security owner reviews before deployment; no secret values in evidence |
| AS-06 | Persistence strategy resolved; commit/distribution remains pending | Documentation is visible under current ignore rules; required skills are selectively force-added | Review the named staged Harness files; do not add archives, captures or generated results |
| AS-07 | Requirement approval, accepted ADRs, CI and full user-study/E2E acceptance unknown | Only ADR template; no CI config found; PDF/spreadsheet not fully reviewed | Owner reviews materials/acceptance responsibility |
| AS-08 | Real Harness grader unavailable | Deny-by-default adapter; NOT_READY manifest | Independently validate project graders and external isolation before real A/B |
