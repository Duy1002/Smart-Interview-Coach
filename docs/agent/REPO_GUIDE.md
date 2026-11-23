# Repository Guide — Smart Interview Coach

Observed from live source on 2026-11-23 at `aad530f` plus working tree. This
snapshot establishes navigation, not runtime health or approved requirements.

## Start here

Vietnamese multimodal interview practice for an HCI course. Read
[README](../../README.md) for purpose/team responsibilities,
[architecture](../architecture/overview.md), [API contract](../api-contract.md),
and [verification](../development/verification.md) before running commands.
Root `AGENTS.md` is the only agent instruction file found. Release/branch
protection and production policies are unknown; `integrate-hci-vad` is the
inspected branch, not a policy.

## Code map (Observed)

| Boundary | Entry points / responsibilities | Consumers and cautions |
| --- | --- | --- |
| Browser | `frontend/src/main.tsx`, `App.tsx`; React 18, TypeScript, Vite 5, Tailwind | Welcome, setup, live, report loading/error, dashboard; v1/v2 share hooks/types |
| Media | `frontend/src/hooks/useAudioRecorder.ts`, `useMediaPipePose.ts` | PCM16 mono 16 kHz; browser face landmarks; external WASM/model downloads |
| Transport | `frontend/src/services/api.ts`, `hooks/useInterviewSession.ts`, `types/index.ts`, `utils/transcriptUpdates.ts` | REST, WebSocket envelope and transcript revisions |
| Backend | `backend/app/main.py`, `api/routes.py`, `api/websocket.py`; FastAPI | Scenarios/questions/config/follow-up; `/ws/session`; metadata before binary audio |
| Feedback/session | `backend/app/services/session_manager.py`, `speech_metrics.py`, `incremental_stt.py`, `core/alert_engine.py` | Timing, partial/final replacement, WPM, Vietnamese fillers, vision gating, summary |
| VAD | `backend/app/services/audio_vad.py`, `silero.py`, `models/README.md` | Bundled licensed ONNX model, per-connection state; explicit failure if unavailable |
| STT | `backend/app/services/stt_client.py` → `model-service/gipformer_stt/main.py`, `recognizer.py` | WAV upload `/v1/audio/transcriptions`; sherpa-onnx; token timestamps; model cache/download |
| Follow-up | `backend/app/services/llm_coach.py` | Configured external chat completions/key failover; local rule fallback |
| Questions | `backend/app/core/questions.py` | Scenario/question source |
| Runtime | `docker-compose.yml`, service Dockerfiles, `frontend/nginx.conf`, `backend/app/config.py` | Frontend host 3000, backend 8008→8000; STT 8091 internal only |
| Verification | `backend/tests/`, `scripts/`, `evaluation/agent_harness/` | See matrix; real evaluation adapter intentionally fails closed |

README assigns audio/integration, vision/feedback, questions/AI and UI/reporting/
user study to four team members. No enforced CODEOWNERS policy was found.

## Constraints and sensitive boundaries

- README goals: mode A suppresses live alerts, B allows quiet feedback; default
  cooldown 15 s and cap 3 per 300 s; no raw media retention, emotion/personality
  inference or recruitment scoring. Preserve these documented goals.
- `backend/app/config.py` distinguishes target WPM 110–165 from alert thresholds
  90/180; rolling WPM defaults to 7 s (valid 5–20). Preserve audio-time anchoring,
  revision replacement, final counting once, ordering and missing-data `None`
  versus zero. Tests cover incremental STT, rolling WPM, N16/N18 and vision gating.
- Inspected sessions live in process/browser memory; no application database
  found in that flow. Preferences persist in localStorage; STT weights persist
  in the Hugging Face Compose volume. Historical `docs/evidence/` includes
  media/transcript artifacts: runtime non-retention is not repository-wide privacy.
- Configuration loads repository-root `.env` via `parents[2] / ".env"` (`override=False`), matching Compose interpolation (no `backend/.env` is loaded). Never print values.
- Backend `/health` calls STT and loads VAD. STT startup can download weights.
  Browser vision fetches jsDelivr/Google assets. Configured follow-up can transmit
  candidate answers externally and incur cost; do not use it as a routine check.
- Backend/model CORS is permissive; inspected routes lack authentication. LLM
  code logs/returns masked key fragments and may log provider responses. Record
  concerns without copying secrets or changing security policy under a docs task.
- `README.md` and `README-RUN-FRONTEND.md` document older ports (`8000`/`8091`),
  `GEMINI_API_KEY` (unused by `llm_coach.py`), and minimal WebSocket examples
  that diverge from current source and [API contract](../api-contract.md).
  Reconcile transport consumers/producers before contract work; see
  [open decisions](../assumptions.md).

## Commands and durable context

Exact checks/prerequisites are in [verification](../development/verification.md).
Vite uses 5173; browser REST/WS defaults target host 8008. A direct backend on
8000 needs explicit `VITE_API_BASE_URL` and `VITE_WS_URL` at dev/build time;
direct backend STT needs `STT_BASE_URL` since its default is a Compose hostname.

Reusable [task protocol](TASK_PROTOCOL.md), [risk rules](RISK_AND_APPROVAL.md),
[context/memory](CONTEXT_AND_MEMORY.md) and [skills](SKILLS_AND_AUTOMATION.md)
remain unchanged. Project conventions: [Harness workflow](../development/agent-harness.md).
Existing sources: README, `docs/api-contract.md`, `docs/evidence/`, course PDF
and task spreadsheet (note: `docs/lectures/` and `docs/evidence/` are local
gitignored directories). Historical captures are not fresh checks.
`docs/decisions/` has only an ADR template, not accepted decisions.

The current `.gitignore` excludes `docs/lectures`, `docs/evidence` and `.agents/`,
not the whole documentation tree. Review and stage only named Harness files
(`AGENTS.md`, `docs/`, `scripts/`, `evaluation/`, `.gitignore`) plus required
skill files selectively force-added under `.agents/skills/`; once tracked they
remain version-controlled despite the `.agents/` rule. Exclude archives, captures,
credentials, caches and generated results. See the new-session checklist in
[Harness workflow](../development/agent-harness.md).
