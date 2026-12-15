# Smart Interview Coach — Architecture

Observed from source on 2026-11-23; this is an implementation map, not a redesign.
[README](../../README.md) retains product context/team responsibilities;
[API contract](../api-contract.md) retains interface documentation.

## Components and data flow

1. React/Vite `frontend/src/App.tsx` loads scenarios/questions over REST and
   coordinates setup, capture, stop, report loading/error and dashboard. Both
   UI variants share session/device hooks.
2. `useMediaPipePose.ts` runs face landmarks in the browser, fetching WASM/model
   assets externally and sending derived metrics rather than video.
   `useAudioRecorder.ts` produces PCM16, 16 kHz mono chunks.
3. `useInterviewSession.ts` sends control/vision/audio metadata and binary frames
   over `/ws/session`. FastAPI `backend/app/api/websocket.py` checks identifiers,
   timestamps, encoding and byte lengths. Each connection owns session/VAD state.
4. Bundled Silero ONNX gates speech; `audio_vad.py` accumulates utterances and
   `incremental_stt.py` schedules partial/final jobs. `stt_client.py` uploads WAVs
   to `model-service/gipformer_stt/main.py`. sherpa-onnx decoding is serialized
   by a decode lock and returns text, tokens and timestamps. `recognizer.py`
   resolves local weights or downloads them from Hugging Face.
5. `session_manager.py` combines speech-time anchors, rolling WPM, fillers and
   vision samples; `alert_engine.py` applies mode/cooldown/rate limits. Partial
   revisions replace contributions; finals count once. Stop freezes capture
   timing, flushes audio, drains STT (60 s timeout), then sends `session_summary`.
6. REST `/api/generate-followup` uses `llm_coach.py`: configured keys enable an
   external chat-completions request with question, answer and scenario; local
   rules provide fallback. This is separate from STT.

## State and trust boundaries

No application database was found in the inspected session flow. Sessions are
in process/browser memory; UI preferences use localStorage; model downloads
persist in a Compose Hugging Face cache volume. Raw audio transiently crosses
browser → backend → configured STT endpoint. Transcripts can leave through the
external follow-up path. Historical evidence includes captured audio/results.

Environment configuration and secret-loading paths are indexed in
[REPO_GUIDE](../agent/REPO_GUIDE.md). Permissive CORS and unauthenticated inspected
routes do not establish production access controls. Startup/health/E2E checks
can perform network calls and must be assessed separately from unit tests.

## Quality and decisions

Preserve quiet mode A/B behavior, temporal alignment, bounded audio handling,
revision correctness and report completeness. Missing metrics differ from zero.
See [requirements evidence](../product/requirements.md),
[verification](../development/verification.md) and [open decisions](../assumptions.md).
No accepted ADR was found; `docs/decisions/ADR-000-template.md` is a template.
