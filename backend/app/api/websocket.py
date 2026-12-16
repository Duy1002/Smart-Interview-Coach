"""WebSocket Handler for Smart Interview Coach.

Manages audio binary streaming, vision metrics synchronization, and realtime alerts.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import time
import uuid
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.audio_vad import UtteranceAccumulator, pcm16_to_wav
from app.config import settings
from app.services.stt_client import STTClient
from app.services.speech_metrics import SpeechMetricsCalculator
from app.services.session_manager import InterviewSession
from app.services.silero import SileroVad
from app.services.incremental_stt import IncrementalDecoder, timed_words, remove_boundary_overlap

logger = logging.getLogger("interview-ws")
router = APIRouter()

stt_client = STTClient()
metrics_calculator = SpeechMetricsCalculator()


@router.websocket("/ws/session")
async def interview_websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    session: InterviewSession | None = None
    sample_rate = settings.audio_sample_rate
    bytes_per_sec = sample_rate * 2
    vad_accumulator = UtteranceAccumulator(
        sample_rate=sample_rate,
        min_speech_duration_sec=settings.silero_min_speech_sec,
        silence_duration_sec=settings.vad_silence_duration_sec,
        speech_start_chunks=settings.vad_speech_start_chunks,
    )
    session_id = str(uuid.uuid4())[:8]
    pending_audio: dict | None = None
    voiced_spans: list[tuple[float, float]] = []
    samples_received = 0
    audio_offset_sec = None
    reported_audio_drift_sec = 0.0
    send_lock = asyncio.Lock()
    ticker = None
    decoder = None
    segment_id = str(uuid.uuid4())
    revision = 0
    last_partial_at = 0.0
    ownership_start = 0.0
    segment_end = 0.0
    continuation_from = None
    finalized_words = {}

    async def send_event(event_type: str, data: dict):
        async with send_lock:
            await websocket.send_json({
                "type": event_type,
                "session_id": session_id,
                "timestamp_ms": int(time.time() * 1000),
                "data": data,
            })

    logger.info("New WebSocket connection accepted (tentative session: %s)", session_id)

    async def tick_wpm():
        while True:
            await asyncio.sleep(1)
            if session and session.is_active:
                await send_event("wpm_update", session.current_wpm())

    async def deliver(job, result, error):
        if not session:
            return
        if error:
            logger.warning("STT failed for segment %s (final=%s): %s", job['id'], job['final'], type(error).__name__)
            if job['final']:
                session.replace_timed_segment(job['id'], [], [])
                session.record_stt_failure(job['id'], job['owned_start'], job['end'], type(error).__name__)
            await send_event("error", {"code": "STT_FAILED", "message": "Không nhận dạng được đoạn âm thanh vừa rồi; hệ thống vẫn tiếp tục ghi nhận các câu sau.", "segment_id": job['id']})
            if job['final']:
                await send_event("speech_segment", {"segment_id": job['id'], "revision": job['revision'], "is_final": True, "transcript": "", "timestamp": job['owned_start'], "speech_start_sec": job['owned_start'], "speech_end_sec": job['end'], "duration_sec": 0, "word_count": 0, "wpm": None, "fillers": []})
            return
        try:
            timed = [(word, stamp) for word, stamp in timed_words(result, job['offset'])
                     if job['owned_start'] <= stamp <= job['end']]
            if job['continuation_from']:
                timed = remove_boundary_overlap(finalized_words.get(job['continuation_from'], []), timed, job['owned_start'])
        except (ValueError, TypeError):
            await deliver(job, None, RuntimeError('Invalid STT timestamps'))
            return
        text = ' '.join(word for word, _ in timed)
        if job['final'] and len(timed) <= 1 and job['duration'] < 0.6:
            session.replace_timed_segment(job['id'], [], [])
            return
        if job['final']:
            finalized_words[job['id']] = timed[-6:]
            if job['continuation_from']:
                finalized_words.pop(job['continuation_from'], None)
        session.replace_timed_segment(job['id'], timed, job['spans'])
        analysis = metrics_calculator.analyze_segment(text, job['duration'])
        if job['final'] and text:
            spans = job['spans'] if job['spans'] else [(job['owned_start'], job['end'])]
            recorded = session.record_speech_segment(
                analysis,
                spans,
                timed_segment_id=job['id'],
                processed_at_sec=round(session.elapsed_sec, 2),
                question_index=job.get('question_index'),
            )
            segment = recorded['segment']
        else:
            recorded = None
            segment = {"question_index": job.get('question_index', 0), "timestamp": job['end'], "transcript": text,
                       "duration_sec": job['duration'], "word_count": len(timed),
                       "wpm": session.current_wpm()['wpm'], "fillers": analysis.fillers_found}
        segment.update(segment_id=job['id'], revision=job['revision'], is_final=job['final'],
                       word_timestamps=[{"word": word, "timestamp_sec": stamp} for word, stamp in timed])
        await send_event("speech_segment", segment)
        await send_event("wpm_update", session.current_wpm())
        if recorded and recorded['alert']:
            await send_event("realtime_alert", recorded['alert'])

    def enqueue(wav, duration, final, pcm_length):
        nonlocal revision
        revision += 1
        decoder.submit({"id": segment_id, "revision": revision, "final": final,
                        "wav": wav, "duration": duration, "end": segment_end,
                        "offset": segment_end - pcm_length / bytes_per_sec,
                        "owned_start": ownership_start, "continuation_from": continuation_from,
                        "spans": list(voiced_spans),
                        "question_index": session.current_question_index if session else 0})
        # Jobs are immutable snapshots; subsequent audio belongs to another revision.

    try:
        try:
            silero = SileroVad(sample_rate)
        except Exception:
            logger.exception("Silero VAD failed to load")
            await send_event("error", {"code": "VAD_UNAVAILABLE", "message": "Speech detector unavailable. Please restart the backend."})
            await websocket.close(code=1011)
            return
        decoder = IncrementalDecoder(stt_client.transcribe_details, deliver)
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                logger.info("WebSocket disconnect message received for session: %s", session_id)
                break

            # Handle Binary: PCM16 audio chunk from browser mic
            if "bytes" in message and message["bytes"]:
                if not pending_audio:
                    logger.warning("AUDIO_METADATA_REQUIRED for session %s (%d bytes)", session_id, len(message["bytes"]))
                    await send_event("error", {"code": "AUDIO_METADATA_REQUIRED", "message": "Audio binary must follow an audio_chunk metadata event."})
                    continue
                pcm_data = message["bytes"]
                metadata, pending_audio = pending_audio, None
                if metadata.get("session_id") != session_id or not session or not session.is_active:
                    logger.warning("AUDIO_SESSION_MISMATCH: got %s, expected %s", metadata.get("session_id"), session_id)
                    await send_event("error", {"code": "AUDIO_SESSION_MISMATCH", "message": "Audio metadata does not match an active session."})
                    continue
                audio_info = metadata.get("data") or {}
                if audio_info.get("encoding") != "pcm_s16le" or audio_info.get("sample_rate_hz") != sample_rate or audio_info.get("channels") != 1 or audio_info.get("byte_length") != len(pcm_data):
                    logger.warning("INVALID_AUDIO_METADATA for session %s: %s (actual bytes=%d)", session_id, audio_info, len(pcm_data))
                    await send_event("error", {"code": "INVALID_AUDIO_METADATA", "message": "Audio metadata does not match the PCM16 payload."})
                    continue
                if len(pcm_data) % 2:
                    await send_event("error", {"code": "INVALID_AUDIO_METADATA", "message": "PCM16 requires complete samples."})
                    continue
                chunk_duration = len(pcm_data) / bytes_per_sec
                received_sec = session.elapsed_sec
                if audio_offset_sec is None:
                    audio_offset_sec = max(0.0, received_sec - chunk_duration)
                start = audio_offset_sec + samples_received / sample_rate
                samples_received += len(pcm_data) // 2
                end = audio_offset_sec + samples_received / sample_rate
                drift_sec = received_sec - end
                if drift_sec - reported_audio_drift_sec > settings.audio_gap_threshold_sec:
                    session.record_system_issue("AUDIO_GAP", "Audio delivery gap detected; missing audio is not synthesized.")
                    reported_audio_drift_sec = drift_sec
                voiced = silero.probability(pcm_data) >= settings.silero_threshold
                if voiced:
                    voiced_spans.append((start, end))
                # Save duration before push resets the accumulator at a boundary.
                before_length = len(vad_accumulator.buffer)
                utterance = vad_accumulator.push_chunk(pcm_data, is_voice=voiced)
                segment_end = end
                if utterance:
                    wav_bytes, duration_sec, _ = utterance
                    # WAV may trim trailing silence: offset must use original buffer length.
                    enqueue(wav_bytes, duration_sec, True, before_length + len(pcm_data))
                    voiced_spans.clear()
                    continuation_from = segment_id if (before_length + len(pcm_data)) / bytes_per_sec >= vad_accumulator.max_segment_sec else None
                    ownership_start = end
                    segment_id = str(uuid.uuid4())
                    revision = 0
                    last_partial_at = end
                elif not voiced and not vad_accumulator.is_speaking:
                    voiced_spans.clear()
                elif voiced and vad_accumulator.is_speaking and end - last_partial_at >= 1.5:
                    voiced_dur = vad_accumulator.voiced_samples / sample_rate
                    if voiced_dur >= settings.silero_min_speech_sec:
                        start_b = vad_accumulator.first_voice_offset or 0
                        span_dur = max(voiced_dur, (vad_accumulator.last_voice_end - start_b) / bytes_per_sec)
                        pcm = bytes(vad_accumulator.buffer)
                        enqueue(pcm16_to_wav(pcm, sample_rate), span_dur, False, len(pcm))
                        last_partial_at = end

            # Handle Text: JSON control & vision events
            elif "text" in message and message["text"]:
                try:
                    payload = json.loads(message["text"])
                except Exception:
                    continue

                msg_type = payload.get("type")
                timestamp_ms = payload.get("timestamp_ms")
                if not isinstance(timestamp_ms, int) or timestamp_ms < 0:
                    await send_event("error", {"code": "INVALID_TIMESTAMP", "message": "timestamp_ms must be a non-negative integer in milliseconds."})
                    continue

                msg_session_id = payload.get("session_id")
                if msg_type != "start_session" and session and msg_session_id != session_id:
                    await send_event("error", {"code": "SESSION_ID_MISMATCH", "message": "Message session_id does not match the active session."})
                    continue

                data = payload.get("data") or {}

                if msg_type == "start_session":
                    if session is not None:
                        await send_event("error", {"code": "SESSION_ALREADY_STARTED", "message": "Session already started."})
                        continue
                    requested_session_id = payload.get("session_id")
                    if not isinstance(requested_session_id, str) or not requested_session_id.strip():
                        await send_event("error", {"code": "INVALID_SESSION_ID", "message": "start_session requires a non-empty session_id."})
                        continue
                    session_id = requested_session_id
                    mode = data.get("mode", payload.get("mode", "B"))
                    session = InterviewSession(session_id=session_id, mode=mode)
                    session.alert_engine.muted = data.get("alerts_enabled", True) is False
                    ticker = asyncio.create_task(tick_wpm())
                    await send_event("session_started", {
                        "session_id": session.session_id,
                        "mode": session.mode,
                        "message": f"Session started in Mode {session.mode}",
                    })
                    logger.info("Interview session started: %s (Mode: %s)", session_id, session.mode)

                elif msg_type == "vision_metric":
                    if session and session.is_active:
                        is_deviated = bool(data.get("is_deviated", payload.get("is_deviated", False)))
                        yaw = float(data.get("yaw", payload.get("yaw", 0.0)))
                        pitch = float(data.get("pitch", payload.get("pitch", 0.0)))
                        face_detected = bool(data.get("face_detected", payload.get("face_detected", False)))
                        landmarks_reliable = bool(data.get("landmarks_reliable", payload.get("landmarks_reliable", face_detected)))
                        raw_dev_sec = data.get("deviation_seconds", payload.get("deviation_seconds"))
                        deviation_seconds = float(raw_dev_sec) if raw_dev_sec is not None else None

                        alert = session.record_vision_metric(
                            is_deviated=is_deviated,
                            yaw=yaw,
                            pitch=pitch,
                            face_detected=face_detected,
                            landmarks_reliable=landmarks_reliable,
                            deviation_seconds=deviation_seconds,
                            preset=data.get("preset"),
                            thresholds=data.get("thresholds"),
                        )
                        if alert:
                            await send_event("realtime_alert", alert)

                elif msg_type == "set_alerts_enabled":
                    if session and session.is_active and isinstance(data.get("enabled"), bool):
                        session.alert_engine.muted = not data["enabled"]
                    else:
                        await send_event("error", {"code": "INVALID_ALERTS_ENABLED", "message": "enabled must be boolean in an active session."})

                elif msg_type == "ai_turn":
                    if session and session.is_active:
                        active = bool(data.get("active", payload.get("active", False)))
                        session.set_ai_turn(active)
                        silero.reset()
                        vad_accumulator._reset()
                        voiced_spans.clear()
                        audio_offset_sec = None
                        samples_received = 0
                        reported_audio_drift_sec = 0.0
                        ownership_start = session.elapsed_sec
                        last_partial_at = session.elapsed_sec
                        segment_id = str(uuid.uuid4())
                        revision = 0
                        continuation_from = None

                elif msg_type == "set_question":
                    if session and session.is_active:
                        raw_idx = data.get("question_index", payload.get("question_index"))
                        if isinstance(raw_idx, int) and not isinstance(raw_idx, bool) and raw_idx >= 0:
                            session.set_question_index(raw_idx)
                elif msg_type == "audio_chunk":
                    if pending_audio is not None:
                        logger.warning("AUDIO_PAYLOAD_MISSING for session %s", session_id)
                        await send_event("error", {"code": "AUDIO_PAYLOAD_MISSING", "message": "Previous audio_chunk metadata was not followed by binary data."})
                    elif not session or not session.is_active or msg_session_id != session_id:
                        logger.warning("SESSION_ID_MISMATCH on audio_chunk: got %s, expected %s", msg_session_id, session_id)
                        await send_event("error", {"code": "SESSION_ID_MISMATCH", "message": "Audio metadata requires the active session_id."})
                    else:
                        pending_audio = payload

                elif msg_type == "stop_session":
                    if session:
                        session.finish_capture()
                    logger.info("Stop session requested for: %s", session_id)
                    before_length = len(vad_accumulator.buffer)
                    remaining = vad_accumulator.flush()
                    if remaining:
                        wav_bytes, duration_sec, _ = remaining
                        enqueue(wav_bytes, duration_sec, True, before_length)
                    try:
                        await asyncio.wait_for(decoder.drain(), timeout=60)
                    except asyncio.TimeoutError:
                        unfinished = decoder.pending_jobs()
                        await decoder.close()
                        if session:
                            for job in unfinished:
                                session.replace_timed_segment(job['id'], [], [])
                                session.record_stt_failure(job['id'], job['owned_start'], job['end'], "STT_TIMEOUT")

                    if session:
                        summary = session.generate_summary()
                        await send_event("session_summary", summary)
                    break
                else:
                    await send_event("error", {"code": "UNKNOWN_EVENT", "message": f"Unknown event type: {msg_type}"})

    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected for session: %s", session_id)
    except Exception as exc:
        logger.error("Error in websocket session %s: %s", session_id, exc, exc_info=True)
        with contextlib.suppress(Exception):
            await send_event("error", {"code": "SESSION_FAILED", "message": "Session processing failed. Please start a new session."})
    finally:
        if decoder:
            await decoder.close()
        if ticker:
            ticker.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await ticker
        logger.info("Cleaning up session %s", session_id)
