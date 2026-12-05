# Verification — Smart Interview Coach

Commands reviewed 2026-11-23. Run from the stated directory after inspecting
current imports/config/fixtures. Static classification is not runtime confinement.
No CI configuration was found; these are local candidates, not enforced gates.
Do not install dependencies or start services just to make a documentation check pass.

## Matrix

| Change / command | Directory | Coverage | Prerequisites and side effects |
| --- | --- | --- | --- |
| `python scripts/validate_skills.py` | root | Skill metadata, size and local references | Stdlib; offline reads; no skill execution |
| `python scripts/validate_harness.py` | root | Required Harness structure and skill validation | Stdlib; offline; presence check does not establish documentation correctness |
| `python -m evaluation.agent_harness.run_eval validate-manifest` | root | Manifest schema | Stdlib; offline; NOT_READY task can still be schema-valid |
| `python -m evaluation.agent_harness.run_eval smoke-test --quiet` | root | Synthetic evaluation infrastructure | Stdlib; offline, no output files requested; not agent-effectiveness evidence |
| `python -m unittest discover -s tests -p test_audio_metrics.py -v` | backend | Audio accumulation, resampling/metrics | Installed backend dependencies; no services; memory-only audio |
| `python -m unittest discover -s tests -p test_alert_engine.py -v` | backend | A/B behavior, cooldown, quota, timeline | Dependencies; no services; explicit session time and memory session |
| `python -m unittest discover -s tests -p test_sliding_window.py -v` | backend | Head deviation/calibration window | Dependencies; no services; synthetic metrics |
| `python -m unittest discover -s tests -p test_vision_gating.py -v` | backend | Missing/unreliable landmarks and gaze completeness | Dependencies; no services |
| `python -m unittest discover -s tests -p test_rolling_wpm.py -v` | backend | Rolling window, silence, timing | Dependencies; no services; mocked clock |
| `python -m unittest discover -s tests -p test_incremental_stt.py -v` | backend | Async cancellation, revisions, overlap, final once | Dependencies; fake decode coroutines, no STT calls |
| `python -m unittest discover -s tests -p test_n16_n18_sync.py -v` | backend | Delayed/out-of-order speech, partial report | Dependencies; no services; mocked clock |
| `python -m unittest discover -s tests -p test_recommendations.py -v` | backend | Summary recommendation rules | Dependencies; no services |
| `python -m unittest discover -s tests -p test_silero_vad.py -v` | backend | Real local ONNX noise rejection/state, mocked WebSocket STT | NumPy, ONNX Runtime, bundled model, FastAPI/httpx; TestClient in-process, no listener; STT patched; native CPU/memory use |
| `python -m unittest discover -s tests -p test_n35_n37_eval.py -v` | backend | N35 label/consent validation, N36 filler P/R/F1 & WPM MAE, N37 P50/P95 math | Stdlib + backend `SpeechMetricsCalculator`; no services, audio files, or external calls |
| `python -m unittest discover -s tests -v` | backend | All inspected test modules | Same local dependencies/model; no external API used by inspected tests; Python bytecode caches may be written |
| `.\node_modules\.bin\tsc.cmd --noEmit` | frontend (PowerShell) | Type-level frontend regressions (`tsconfig.json` uses `strict: false`) | Existing node_modules; offline, no emitted JS; no test script installed |
| `npm run build` | frontend | TypeScript plus Vite production bundle (`vite.config.ts` uses `@vitejs/plugin-react` only) | Existing dependencies; writes gitignored `dist/`; does not prove browser interactions |

Backend config imports load repository-root `.env` (`backend/app/config.py`
resolves `parents[2] / ".env"`, `override=False`), and a root `.env` file is
present locally; inherited settings can affect test results (for example,
`SILERO_THRESHOLD` in `test_websocket_noise_never_calls_stt`). Do not dump
credentials/environment. Test classification assumes the inspected tests/mocks
remain intact. Python runtime >=3.10 is declared by the model package (<3.14);
backend requirements are listed in `backend/requirements.txt`, not a locked
environment. Frontend has `package-lock.json`.

## Integration, workflow and performance

Cross-service or WebSocket changes need producer/consumer review of
`frontend/src/types/index.ts`, `hooks/useInterviewSession.ts`, backend
`api/websocket.py`, `session_manager.py`, model responses and `docs/api-contract.md`.
The local mocked tests do not establish real microphone, browser, or STT health.
There is no inspected dedicated model-service test suite or browser E2E runner.

For an explicitly authorized local workflow, use synthetic/non-sensitive input:
select scenario, test device denial/recovery, start A and B, send speech/vision,
stop and wait for summary, inspect partial data/error handling and disconnect.
Check metadata/session mismatch errors, no-face behavior, transcript replacement,
alert limits, both UI versions and report timeout/retry. Record services, settings,
input provenance and results; never use a participant recording by default.

Service startup is separate from isolated verification: Compose builds/pulls,
binds 3000/8008, starts containers and writes a persistent model cache. STT startup
can download weights; backend health calls STT and loads ONNX. Browser vision
fetches remote assets and requests camera/mic permission. Follow-up with configured
keys can incur cost and transmit transcripts; obtain specific approval where
required by the risk policy before paid/sensitive outbound actions.

`docs/evidence/week-*/capture_*.py` and `docs/evidence/N02/` probes are historical
utilities in local gitignored `docs/evidence/`, not an offline test suite (and
will not be present on a clean clone). For example `capture_ws` connects to a live
backend and writes captures; Silero pipeline verification calls STT and writes
results. Inspect each script and its endpoints/output paths before use. Do not
overwrite historical evidence or execute wildcard evidence scripts.

Performance evidence should use fixed synthetic/approved audio, documented
hardware/model/settings and measured STT latency, WPM update delay and bounded
buffer/cancellation behavior. Historical N02 results are not a comparable fresh
baseline; no new latency/SUS/accuracy threshold is invented here.

## Evidence and completion

On 2026-11-23, Python 3.11.9 ran the backend discovery command above: **51 tests
passed** (1.473 s test-runner time). This includes local ONNX and mocked WebSocket
integration, not live STT/LLM/browser integration. Tooling and typecheck outcomes
are recorded in [adaptation evaluation](agent-harness-adaptation.md).

Run targeted checks for the affected surface; expand for shared contracts.
Keep implementation, local verification, integration, acceptance and deployment
separate. No CI was installed in this documentation task. If CI is introduced,
start with the reviewed offline validators/smoke checks; keep independent graders
outside candidate write permissions and use no paid calls/shared data by default.

## Windows Unicode workspace pilot

If a CLI prints a non-ASCII workspace path (such as Vietnamese characters) and
raises `UnicodeEncodeError` under a Windows cp1252 console (applicable to
`run_eval` and `validate_skills.py --json`), use process-local UTF-8:

```powershell
python -X utf8 -m evaluation.agent_harness.run_eval validate-manifest
```

In a UTF-8 console (`sys.stdout.encoding == 'utf-8'`), the plain invocation also
succeeds; `-X utf8` enforces UTF-8 per process without changing global encoding
settings or application code. Manifest schema success still does not make the
example task `READY`.

## Phase 2 offline regressions (2026-11-25)

`python -X utf8 -m unittest discover -s tests -p test_phase2_metrics.py -v`
from backend covers nullable vs measured-zero metrics, final delivery during drain,
partial summary on timeout, active/queued cancellation metadata, PCM clock skew
+/-5 s and delivery gaps, session-clock alerts, WebSocket mute synchronization,
vision edges, irregular intervals, no-face default, preset metadata and capped
capture tail. Uses synthetic in-memory PCM, mocked VAD/STT, and in-process
TestClient (no listener, paid calls or model downloads). New gap settings are
positive validated env values and forwarded by Compose; no Compose was run.

Frontend typecheck and production build pass locally. Build writes ignored dist/
and warns about a JS chunk over 500 kB; browser interaction is not established.
Historical N36/N37 captures remain unchanged and require separate re-evaluation.

Final Phase 2 check: `python -X utf8 -m unittest discover -s tests -q` passed
**78 tests** (1.395 s, exit 0), including 14 Phase 2 regressions. Typecheck
and production build passed; these are local checks, not live integration.
