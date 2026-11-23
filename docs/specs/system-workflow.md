# Interview workflow — observed implementation

Reviewed 2026-11-23. See [architecture](../architecture/overview.md) for boundaries
and [API contract](../api-contract.md) for documented payloads.

The browser loads scenarios/questions, requests device permissions and starts a
WebSocket session with nonempty `session_id`, integer `timestamp_ms` and mode in
`data`. JSON uses `type`, `session_id`, `timestamp_ms`, `data`. Each binary PCM16
mono 16 kHz frame must follow matching `audio_chunk` metadata with `byte_length`.

During capture Silero gates audio, incremental STT supplies partial/final results,
and the backend emits speech, WPM and permitted alerts. Derived vision metrics
are independent; missing/unreliable landmarks must not become reliable gaze.
Revisions replace contributions and finals count once.

On stop the backend freezes capture time, flushes speech, drains STT (60 s
 timeout), sends `session_summary` and exits the loop. The UI waits for the
summary with report loading/error/retry handling. Missing speech/vision metrics
are distinct from measured zero. Disconnect cancels background processing;
no durable session recovery store was found. VAD/STT failures must not be
represented as fabricated successful measurements.

Follow-up questions use REST separately and may call an external LLM. Do not
exercise with real answers/keys without suitable authorization. See
[verification](../development/verification.md). Old minimal README WebSocket
examples omit fields required by current code.
