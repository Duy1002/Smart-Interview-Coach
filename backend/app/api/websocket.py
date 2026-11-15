"""WebSocket Handler for Smart Interview Coach.

Manages audio binary streaming, vision metrics synchronization, and realtime alerts.
"""

from __future__ import annotations

import json
import logging
import uuid
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.audio_vad import UtteranceAccumulator
from app.services.stt_client import STTClient
from app.services.speech_metrics import SpeechMetricsCalculator
from app.services.session_manager import InterviewSession

logger = logging.getLogger("interview-ws")
router = APIRouter()

stt_client = STTClient()
metrics_calculator = SpeechMetricsCalculator()


@router.websocket("/ws/session")
async def interview_websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    session: InterviewSession | None = None
    vad_accumulator = UtteranceAccumulator()
    session_id = str(uuid.uuid4())[:8]

    logger.info("New WebSocket connection accepted (tentative session: %s)", session_id)

    async def process_utterance(wav_bytes: bytes, duration_sec: float):
        if not session or not session.is_active:
            return

        # 1. Transcribe via Gipformer STT
        transcript = await stt_client.transcribe_wav(wav_bytes)
        if not transcript:
            return

        # 2. Analyze speech metrics
        analysis = metrics_calculator.analyze_segment(transcript, duration_sec)

        # 3. Record in session manager
        result = session.record_speech_segment(analysis)

        # 4. Notify frontend
        await websocket.send_json({
            "type": "speech_segment",
            "data": result["segment"],
        })

        # 5. Send real-time alert if triggered
        if result["alert"]:
            await websocket.send_json({
                "type": "realtime_alert",
                "data": result["alert"],
            })

    try:
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                logger.info("WebSocket disconnect message received for session: %s", session_id)
                break

            # Handle Binary: PCM16 audio chunk from browser mic
            if "bytes" in message and message["bytes"]:
                pcm_data = message["bytes"]
                utterance = vad_accumulator.push_chunk(pcm_data)
                if utterance:
                    wav_bytes, duration_sec, _ = utterance
                    await process_utterance(wav_bytes, duration_sec)

            # Handle Text: JSON control & vision events
            elif "text" in message and message["text"]:
                try:
                    payload = json.loads(message["text"])
                except Exception:
                    continue

                msg_type = payload.get("type")

                if msg_type == "start_session":
                    mode = payload.get("mode", "B")
                    session = InterviewSession(session_id=session_id, mode=mode)
                    await websocket.send_json({
                        "type": "session_started",
                        "data": {
                            "session_id": session.session_id,
                            "mode": session.mode,
                            "message": f"Session started in Mode {session.mode}",
                        }
                    })
                    logger.info("Interview session started: %s (Mode: %s)", session_id, session.mode)

                elif msg_type == "vision_metric":
                    if session and session.is_active:
                        is_deviated = bool(payload.get("is_deviated", False))
                        yaw = float(payload.get("yaw", 0.0))
                        pitch = float(payload.get("pitch", 0.0))
                        face_detected = bool(payload.get("face_detected", True))
                        landmarks_reliable = bool(payload.get("landmarks_reliable", face_detected))
                        raw_dev_sec = payload.get("deviation_seconds")
                        deviation_seconds = float(raw_dev_sec) if raw_dev_sec is not None else None

                        alert = session.record_vision_metric(
                            is_deviated=is_deviated,
                            yaw=yaw,
                            pitch=pitch,
                            face_detected=face_detected,
                            landmarks_reliable=landmarks_reliable,
                            deviation_seconds=deviation_seconds,
                        )
                        if alert:
                            await websocket.send_json({
                                "type": "realtime_alert",
                                "data": alert,
                            })

                elif msg_type == "stop_session":
                    logger.info("Stop session requested for: %s", session_id)
                    # Flush remaining buffered speech
                    remaining = vad_accumulator.flush()
                    if remaining:
                        wav_bytes, duration_sec, _ = remaining
                        await process_utterance(wav_bytes, duration_sec)

                    if session:
                        summary = session.generate_summary()
                        await websocket.send_json({
                            "type": "session_summary",
                            "data": summary,
                        })
                    break

    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected for session: %s", session_id)
    except Exception as exc:
        logger.error("Error in websocket session %s: %s", session_id, exc, exc_info=True)
    finally:
        logger.info("Cleaning up session %s", session_id)
