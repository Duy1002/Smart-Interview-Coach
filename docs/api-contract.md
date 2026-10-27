# Frontend implementation and API contract

Checked against the FastAPI routes, WebSocket handler, session manager, and React client in this repository.

## Screens and data flow

- Scenario setup loads scenario and question data from REST. The UI shows loading, empty, error, and retry states and only enables Start when the backend has supplied a scenario and questions and the webcam is ready.
- Starting a session requests microphone access, sends the existing WebSocket `start_session` event, and enters the live screen only after `session_started` arrives.
- Live speech and vision data use the existing WebSocket messages. The alert switch only hides or shows incoming alerts in this browser: the backend protocol has no runtime alert-toggle event. Mode A suppresses real-time alerts server-side; Mode B enables them.
- Stopping a session waits for `session_summary` over the WebSocket. The dashboard displays that real response. It is held in frontend state only; it is not persisted and cannot be loaded again after a refresh.
- The backend has no pause/resume, session status, report retrieval, or session creation REST endpoint. The frontend does not present unsupported pause/resume controls or fabricate a saved report.

## REST endpoints

Base URL defaults to `http://localhost:8000`; frontend deployments can set `VITE_API_BASE_URL` and `VITE_WS_URL`.

### `GET /health`

Returns `status`, `service`, and the STT service health result in `stt_service`.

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

The stable `id` is the scenario selection value.

### `GET /api/scenarios/{scenario_id}`

Returns one scenario with its `id`, `title`, `description`, `target_role`, `icon`, and `questions`. A missing ID returns HTTP 404 with `{"detail":"Scenario not found"}`.

### `GET /api/questions?scenario={scenario_id}`

Returns `{"scenario": "...", "questions": [...]}`. A question contains `id`, `category`, `text`, `hint`, and optional `topic`. Omitting the query selects `ai_intern`.

Current backend behavior for an unknown scenario is to return the default `ai_intern` questions while echoing the unknown scenario value. The frontend selects only IDs returned by `GET /api/scenarios`; if the backend data becomes stale, it may still silently return default questions because it echoes the unknown ID. This is a backend contract limitation.

### `GET /api/config`

Returns `target_wpm_range`, `vietnamese_fillers`, `cooldown_seconds`, `max_alerts_per_period`, and `deviation_trigger_sec`.

### `POST /api/generate-followup`

Request:

```json
{
  "current_question": "...",
  "candidate_answer": "...",
  "scenario": "ai_intern"
}
```

`scenario` is optional in the backend and defaults to `ai_intern`; `api_key` is also accepted by the backend but is not sent by this frontend. A successful result contains `success`, `followup_question`, `source`, and `model`. The service can return its rule-engine fallback. Pydantic validation failures use FastAPI's HTTP 422 response.

There is no `POST /api/sessions`, `GET /api/sessions/{id}`, or `GET /api/sessions/{id}/report` in the current backend. Session start/stop and the report response use WebSocket instead.

## WebSocket `/ws/session`

The browser connects to `ws://{host}:8000/ws/session` (or `wss` when the page is HTTPS). Client and server JSON messages use `{ "type": "...", "data": ... }` where the current event handler defines a `data` member; control events may have top-level fields.

| Direction | Message | Payload |
| --- | --- | --- |
| Client → server | `start_session` | top-level `mode`: `A` or `B` |
| Server → client | `session_started` | `data`: `session_id`, `mode`, `message` |
| Client → server | binary frame | PCM16 microphone bytes |
| Server → client | `speech_segment` | `data`: timestamp, transcript, duration, word count, WPM, fillers |
| Client → server | `vision_metric` | top-level `is_deviated`, `yaw`, `pitch`, `face_detected` |
| Server → client | `realtime_alert` | `data`: category, code, message, timestamp; only when backend alert rules trigger and mode is B |
| Client → server | `stop_session` | no payload |
| Server → client | `session_summary` | `data`: session metrics, transcript segments, timeline events, filler breakdown, recommendations |

The backend ignores malformed JSON and unrecognized message types. On disconnect it cleans up the in-memory session. Reconnecting the socket does not restore the previous session.

## Error and unavailable-data behavior

- Scenario/question fetches check HTTP status, show the backend error, and can be retried. Empty server lists are explicit empty states; local data is not represented as a successful backend response.
- Start does not enter the interview view until `session_started` is received. Permission or connection failures are visible.
- A dropped WebSocket stops local capture and displays a reconnect action plus the limitation that the current session cannot be resumed.
- The report shows a waiting state for `session_summary`, and an error state if the server does not send it. Because no report endpoint exists, the error view only offers a retry of the existing `stop_session` event when the original WebSocket is still connected and the session remains active; it does not pretend to download a saved report.
- If no transcript exists, speech metrics display as unavailable rather than zero. The summary schema has no vision frame count, so its gaze percentage cannot distinguish “no frames processed” from a genuine 100% result; the report labels this contract limitation.

## Known backend limitations

- Reports and sessions are in memory for the active WebSocket only; no history survives disconnect/restart and no REST reload path exists.
- The WebSocket contract has no runtime alert-toggle or pause/resume messages. The visible alert switch only controls local presentation.
- The summary has no vision sample count, which limits interpretation of the gaze percentage.
- The frontend can reconnect the transport, but the backend cannot resume an interrupted session.

