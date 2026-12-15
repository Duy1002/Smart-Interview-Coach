# Frontend implementation and API contract

Observed against the FastAPI routes (`backend/app/api/routes.py`), WebSocket handler (`backend/app/api/websocket.py`), session manager (`backend/app/services/session_manager.py`), and React client (`frontend/src/services/api.ts`, `frontend/src/hooks/useInterviewSession.ts`, `frontend/src/types/index.ts`) at `aad530f`.

## Screens and data flow

- Scenario setup loads scenario and question data from REST. The UI shows loading, empty, error, and retry states and enables Start only when the backend has supplied a scenario and questions and the WebSocket is connected.
- Starting a session requests microphone access, sends the WebSocket `start_session` event, and enters the live screen only after `session_started` arrives.
- Live speech and vision data use the WebSocket protocol below. The alert switch sends `set_alerts_enabled` to the backend; muted candidates are logged as `user_muted` without spending quota or cooldown. Mode A suppresses real-time alerts server-side; Mode B enables them.
- Stopping a session freezes capture timing, drains pending STT jobs (60 s backend timeout), and waits for `session_summary` over the WebSocket. The frontend times out waiting after 15 s on initial finish (12 s on retry) and holds the summary in React state only; it is not persisted and cannot be reloaded after a refresh.
- The backend has no pause/resume, session status, report retrieval, or session creation REST endpoint. The frontend does not present unsupported pause/resume controls or fabricate a saved report.

## REST endpoints

Browser REST defaults to `http://{hostname}:8008` (matching Compose port mapping `8008:8000`); direct local Uvicorn defaults to port `8000` and requires setting `VITE_API_BASE_URL` and `VITE_WS_URL`.

### `GET /health`

Returns `status` (`"ok"` when both STT and Silero VAD are healthy, `"degraded"` otherwise), `service`, `stt_service` (upstream STT `/health` result or `unreachable`), and `vad` (Silero ONNX readiness).

### `GET /api/scenarios`

Response shape:

```json
{
  "scenarios": [
    {
      "id": "ai_intern",
      "title": "...",
      "description": "...",
      "target_role": "...",
      "icon": "Bot",
      "question_count": 6
    }
  ]
}
```

The stable `id` is the scenario selection value (`ai_intern`, `general_hr`).

### `GET /api/scenarios/{scenario_id}`

Returns one scenario with its `id`, `title`, `description`, `target_role`, `icon`, and `questions`. A missing ID returns HTTP 404 with `{"detail":"Scenario not found"}`.

### `GET /api/questions?scenario={scenario_id}`

Returns `{"scenario": "...", "questions": [...]}`. A question contains `id`, `category`, `text`, `hint`, and optional `topic`. Omitting the query or supplying an unknown `scenario_id` falls back to `ai_intern` and reports `"scenario": "ai_intern"`.

### `GET /api/config`

Returns `target_wpm_range`, `vietnamese_fillers`, `cooldown_seconds`, `max_alerts_per_period`, `alert_period_seconds`, `alert_display_seconds`, `deviation_trigger_sec`, and `alert_sound_enabled`.

### `POST /api/generate-followup`

Request:

```json
{
  "current_question": "...",
  "candidate_answer": "...",
  "scenario": "ai_intern"
}
```

`scenario` is optional in the backend and defaults to `ai_intern`; `api_key` is also accepted by the backend but is not sent by this frontend. A successful result contains `success`, `followup_question`, `source` (`rule_based`, `openai_compatible`, or `smart_fallback`), and optional `model`, `reasoning`, or `key_used`. Pydantic validation failures use FastAPI's HTTP 422 response.

There is no `POST /api/sessions`, `GET /api/sessions/{id}`, or `GET /api/sessions/{id}/report` in the current backend. Session start/stop and the report response use WebSocket instead.

## WebSocket `/ws/session`

The browser connects to `ws://{hostname}:8008/ws/session` (or `wss` when HTTPS, overridable via `VITE_WS_URL`). Every JSON message uses the envelope:

```json
{
  "type": "...",
  "session_id": "<uuid-or-id>",
  "timestamp_ms": 1700000000000,
  "data": {}
}
```

`timestamp_ms` must be a non-negative integer; non-`start_session` messages must match the active `session_id`.

| Direction | Message | Payload / Notes |
| --- | --- | --- |
| Client → server | `start_session` | Non-empty `session_id`, `timestamp_ms`, `data.mode`: `A` or `B` |
| Server → client | `session_started` | `data`: `session_id`, `mode`, `message` |
| Client → server | `audio_chunk` + binary frame | Metadata JSON (`encoding: "pcm_s16le"`, `sample_rate_hz: 16000`, `channels: 1`, `byte_length`) MUST immediately precede each PCM16 binary frame |
| Client → server | `vision_metric` | `data`: `is_deviated`, `yaw`, `pitch`, `face_detected`, `landmarks_reliable`, optional `is_window_deviated`, `tracking_status`, diagnostic `deviation_seconds`, `preset`, `thresholds` |
| Server → client | `wpm_update` | `data`: `wpm` (`number \| null`), `word_count`, `speaking_duration_sec`, `denominator_sec`, `rate_basis`, `window_sec`, `window_end_sec`, `timing_method` |
| Server → client | `speech_segment` | `data`: `segment_id`, `revision`, `is_final`, `timestamp`, `speech_start_sec`, `speech_end_sec`, `processed_at_sec`, `transcript`, `duration_sec`, `word_count`, `wpm`, `segment_wpm`, `wpm_window_sec`, `fillers`, `word_timestamps` |
| Server → client | `realtime_alert` | `data`: `category`, `code`, `message`, `timestamp`, `sound`, optional `related_segment_id`, `occurred_at_sec`, `dispatched_at_sec` (only in Mode B when rules trigger) |
| Server → client | `error` | `data`: `code` (e.g., `VAD_UNAVAILABLE`, `STT_FAILED`, `AUDIO_METADATA_REQUIRED`, `UNKNOWN_EVENT`, `SESSION_ID_MISMATCH`), `message`, optional `segment_id` |
| Client → server | `stop_session` | `session_id`, `timestamp_ms`, `data: {}` |
| Server → client | `session_summary` | `data`: session metrics, `average_wpm` (`null` when no speech or no positive denominator), `gaze_contact_percentage` (`null` when no measured vision duration), `fillers`, `transcripts`, `timeline_events`, `recommendations`, `alerts_summary`, `data_completeness` |

Malformed JSON is ignored; unrecognized `type` values return an `error` event with `code: "UNKNOWN_EVENT"`. On disconnect the backend cancels background decoding and cleans up the in-memory session. Reconnecting the socket does not restore the previous session.

## Error and unavailable-data behavior

- Scenario/question fetches check HTTP status, show the backend error, and can be retried. Empty server lists are explicit empty states; local data is not represented as a successful backend response.
- Start does not enter the interview view until `session_started` is received. Permission or connection failures are visible.
- A dropped WebSocket stops local capture and displays a reconnect action plus the limitation that the current session cannot be resumed.
- The report shows a waiting state for `session_summary` (with partial-data viewing available in V2 after delay/error), and an error state if the server does not send it. Because no report endpoint exists, retry re-sends `stop_session` only while the original WebSocket remains connected and active.
- Backend `session_summary.data_completeness` reports `has_speech`, `has_vision`, `stt_failed_count`, `stt_failed_segments`, `valid_vision_frames`, `unmeasurable_vision_frames`, and `is_partial`, with `average_wpm: null` and `gaze_contact_percentage: null` when unmeasured. UI V2 (`v2-executive-report.tsx`, default) renders completeness indicators; Both report UIs display missing metrics as unavailable.

## Known backend limitations

- Reports and sessions are in memory for the active WebSocket only; no history survives disconnect/restart and no REST reload path exists.
- The WebSocket contract has no pause/resume messages.
- The frontend can reconnect the transport, but the backend cannot resume an interrupted session.

## Phase 2 metric and time semantics (2026-11-25)

- `start_session.data.alerts_enabled` is optional, defaults to true, and carries the initial browser preference. During capture, `set_alerts_enabled` uses the normal envelope with `data: {"enabled": false}` (or true). Missing/non-boolean enabled or inactive capture returns `INVALID_ALERTS_ENABLED`.
- Alert cooldown and quota use nondecreasing session seconds, clamping backward input to the latest evaluated time. The first candidate at 0 s is eligible. Suppression order: `mode_a`, `user_muted`, `quota_exceeded`, `cooldown_active`. Muted candidates spend neither quota nor cooldown.
- Audio spans use `offset + cumulative_samples / sample_rate`, with offset `max(0, first_server_receive_elapsed - first_chunk_duration)`. Client timestamp is diagnostic, never used for speech spans/WPM. PCM16 payloads must contain complete samples. Every additional drift exceeding `AUDIO_GAP_THRESHOLD_SEC` (default 1 s) between server elapsed and audio timeline records `AUDIO_GAP` in summary `system_issues`. No audio/silence is synthesized. Vision and dispatch use server session seconds: speech can lag after delivery gaps. See [ADR-001](decisions/ADR-001-audio-time-base.md).
- STT results received during stop/drain are retained. At the unchanged 60 s timeout, outstanding work is cancelled; each unique unfinished segment is recorded in `data_completeness.stt_failed_segments` with `error_code: "STT_TIMEOUT"`. The server still sends `session_summary` with `data_completeness.is_partial: true`. Completed transcripts remain available.
- `speech_segment.wpm` is `number | null`, including null on failed STT or partials without measured WPM. `average_wpm` and `fillers.rate_per_min` are null without speech or a positive denominator. Measured speech with no fillers has rate 0. Both report UIs and live transcript views display missing values as unavailable.
- Vision option A: FE supplies instantaneous `is_deviated` using calibrated pose and unchanged presets, plus `preset` (standard/strict/relaxed/custom) and `thresholds: {"yaw": 25, "pitch": 20}`. Summary `vision_thresholds_used` lists distinct observed configurations. BE owns the alert window; client `deviation_seconds` and `is_window_deviated` are UI/diagnostic only. Missing `face_detected` is false.
- Gaze uses previous reliable state over successive server-received sample intervals. Intervals longer than `VISION_MAX_GAP_SEC` (default 1 s) are excluded and reset window/edge state. Lost/unreliable face closes the preceding bounded interval, then resets tracking. Capture finish counts the final state for at most this max gap, once. Summary `gaze_measured_sec` and `gaze_deviated_sec` expose durations; percentage is `100 * (1 - deviated / measured)`, or null at zero duration, including a single instantaneous sample. `has_vision` reflects measured duration; frame counters remain diagnostic.
- Each sustained deviation episode emits one `vision_deviation` and at most one alert candidate (including suppression), with `occurred_at_sec`/`dispatched_at_sec`. Recovery, lost face or a long sample gap re-arms the edge. A lone deviated sample cannot trigger even with client duration. Backend window/trigger remain 6 s / 5 s.
