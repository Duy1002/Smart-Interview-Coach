"""Session Manager: Coordinates session lifecycle, synchronization, and final reporting."""

from __future__ import annotations

import time
from typing import Any
from collections import Counter, deque

from app.config import settings
from app.core.alert_engine import AlertEngine
from app.services.speech_metrics import SpeechAnalysisResult


class InterviewSession:
    def __init__(self, session_id: str, mode: str = "B"):
        self.session_id = session_id
        self.mode = mode.upper()  # "A" (no live alerts) or "B" (live alerts)
        self.start_time: float = time.time()
        self.end_time: float | None = None
        self.is_active: bool = True

        # Audio & Speech tracking
        self.total_speaking_duration_sec: float = 0.0
        self.total_words_count: int = 0
        self.transcripts: list[dict[str, Any]] = []
        self.detected_fillers: list[dict[str, Any]] = []
        self.recent_speech = deque()
        self.timed_segments = {}

        # Vision tracking
        self.total_vision_frames: int = 0
        self.deviated_vision_frames: int = 0
        self.unmeasurable_vision_frames: int = 0
        self.total_deviation_duration_sec: float = 0.0
        self.is_currently_deviated: bool = False
        self.deviation_started_at: float | None = None
        self.vision_window_history: list[tuple[float, float, bool]] = []
        self.last_vision_sample_time: float | None = None
        self.last_vision_deviated: bool = False

        # Timeline events & Data completeness tracking (N16, N17, N18)
        self.timeline_events: list[dict[str, Any]] = []
        self.stt_failed_segments: list[dict[str, Any]] = []
        self.system_issues: list[dict[str, Any]] = []

        # Alert Controller
        self.alert_engine = AlertEngine(mode=self.mode)

        # Track AI turns & active candidate answer spans (excludes AI reading/thinking & idle question gaps)
        self.ai_turn_started_at: float | None = None
        self.ai_turn_duration_sec: float = 0.0
        self.last_ai_turn_ended_elapsed_sec: float = 0.0
        self.current_turn_start_sec: float | None = None
        self.last_turn_speech_end_sec: float | None = None
        self.total_answer_duration_sec: float = 0.0

    def replace_timed_segment(self, segment_id, words, spans):
        self.timed_segments[segment_id] = (words, spans)

    @property
    def elapsed_sec(self) -> float:
        return max(0.0, (self.end_time if self.end_time is not None else time.time()) - self.start_time)

    def mark_turn_boundary(self) -> None:
        """Reset candidate answer turn boundary (e.g. when AI speaks or candidate moves to next question)."""
        self.current_turn_start_sec = None
        self.last_turn_speech_end_sec = None

    def set_ai_turn(self, active: bool) -> None:
        now = time.time()
        if active:
            self.mark_turn_boundary()
            if self.ai_turn_started_at is None:
                self.ai_turn_started_at = now
        else:
            if self.ai_turn_started_at is not None:
                self.ai_turn_duration_sec += max(0.0, now - self.ai_turn_started_at)
                self.ai_turn_started_at = None
                self.last_ai_turn_ended_elapsed_sec = max(0.0, now - self.start_time)

    @property
    def total_ai_turn_sec(self) -> float:
        total = self.ai_turn_duration_sec
        if self.ai_turn_started_at is not None:
            ref_end = self.end_time if self.end_time is not None else time.time()
            total += max(0.0, ref_end - self.ai_turn_started_at)
        return total

    @property
    def candidate_elapsed_sec(self) -> float:
        return max(0.0, self.elapsed_sec - self.total_ai_turn_sec)

    def finish_capture(self):
        if self.end_time is None:
            self.end_time = time.time()
        self.set_ai_turn(False)

    def current_wpm(self, now: float | None = None, turn_floor: float | None = None) -> dict[str, Any]:
        is_live_query = now is None
        now = self.elapsed_sec if now is None else now
        if is_live_query and self.ai_turn_started_at is not None:
            return {
                "wpm": None,
                "word_count": 0.0,
                "speaking_duration_sec": 0.0,
                "denominator_sec": 0.0,
                "rate_basis": "ai_turn_paused",
                "window_sec": settings.wpm_window_sec,
                "window_end_sec": round(now, 3),
                "timing_method": "paused",
            }
        raw_cutoff = now - settings.wpm_window_sec
        cutoff = max(0.0, raw_cutoff)
        if turn_floor is not None:
            cutoff = max(cutoff, turn_floor)
        elif is_live_query:
            floor = self.current_turn_start_sec if self.current_turn_start_sec is not None else self.last_ai_turn_ended_elapsed_sec
            cutoff = max(cutoff, floor)
        # STT can complete out of order: filter rather than assuming sorted arrival.
        self.recent_speech = deque(item for item in self.recent_speech if item[1] > raw_cutoff)
        words = duration = 0.0
        for start, end, count in self.recent_speech:
            overlap = max(0.0, min(end, now) - max(start, cutoff))
            if end > start:
                words += count * overlap / (end - start)
                duration += overlap
        window_duration = min(max(now - cutoff, 0.0), settings.wpm_window_sec)
        for segment_id, (timed, spans) in list(self.timed_segments.items()):
            if spans and max(end for _, end in spans) <= raw_cutoff:
                del self.timed_segments[segment_id]
                continue
            words += sum(cutoff < stamp <= now for _, stamp in timed)
            duration += sum(max(0, min(end, now) - max(start, cutoff)) for start, end in spans)
        # Avoid unstable tiny denominator (<1.2s) on the very first syllable of a live turn
        effective_denom = max(window_duration, duration, 1.2) if (is_live_query and words > 0) else window_duration
        return {
            "wpm": round(words * 60 / effective_denom, 1) if effective_denom > 0 and words > 0 else None,
            "word_count": round(words, 3),
            "speaking_duration_sec": round(duration, 3),
            "denominator_sec": round(effective_denom, 3),
            "rate_basis": "candidate_answer_window",
            "window_sec": settings.wpm_window_sec,
            "window_end_sec": round(now, 3),
            "timing_method": "stt_token_emission_times" if self.timed_segments else "no_current_tokens",
        }

    def record_speech_segment(
        self,
        analysis: SpeechAnalysisResult,
        speech_spans: list[tuple[float, float]] | None = None,
        timed_segment_id: str | None = None,
        processed_at_sec: float | None = None,
    ) -> dict[str, Any]:
        """Record an analyzed speech utterance with synchronized N16 timestamps and return any real-time alert."""
        t = round(self.elapsed_sec if processed_at_sec is None else processed_at_sec, 2)
        spans = speech_spans if speech_spans is not None else [(max(0.0, t - analysis.duration_sec), t)]
        span_duration = sum(end - start for start, end in spans)
        if span_duration > 0 and timed_segment_id is None:
            for start, end in spans:
                self.recent_speech.append((start, end, analysis.word_count * (end - start) / span_duration))

        # N16: Separate true speech occurrence time from STT processing completion time
        if spans:
            speech_start_sec = round(min(s for s, _ in spans), 2)
            speech_end_sec = round(max(e for _, e in spans), 2)
        else:
            speech_end_sec = t
            speech_start_sec = round(max(0.0, t - analysis.duration_sec), 2)

        segment_id = timed_segment_id or f"seg_{len(self.transcripts) + 1}"

        # True utterance wall-clock span (from first speech frame to last speech frame, including consonants & micro-gaps)
        utterance_span = max(analysis.duration_sec, round(speech_end_sec - speech_start_sec + 0.12, 2))

        # Accumulate active candidate answer time (includes natural <=4s breath pauses within an answer;
        # excludes AI reading/thinking turns, pre-answer waiting, and post-answer button delays)
        if self.current_turn_start_sec is None or self.last_turn_speech_end_sec is None:
            self.current_turn_start_sec = speech_start_sec
            self.total_answer_duration_sec += utterance_span
        else:
            gap = max(0.0, speech_start_sec - self.last_turn_speech_end_sec)
            if gap <= 4.0:
                self.total_answer_duration_sec += gap + utterance_span
            else:
                # Long pause (>4s): start a fresh pacing window so an interruption doesn't skew WPM
                self.current_turn_start_sec = speech_start_sec
                self.total_answer_duration_sec += utterance_span
        self.last_turn_speech_end_sec = max(self.last_turn_speech_end_sec or 0.0, speech_end_sec)

        utterance_wpm = round((analysis.word_count * 60.0) / utterance_span, 1) if utterance_span > 0 else 0.0
        rolling = self.current_wpm(now=speech_end_sec, turn_floor=self.current_turn_start_sec)
        rolling_wpm = rolling["wpm"] if rolling["wpm"] is not None else utterance_wpm
        window_words = max(rolling["word_count"], float(analysis.word_count))
        self.total_speaking_duration_sec += utterance_span
        self.total_words_count += analysis.word_count

        segment_record = {
            "segment_id": segment_id,
            "timestamp": speech_start_sec,
            "speech_start_sec": speech_start_sec,
            "speech_end_sec": speech_end_sec,
            "processed_at_sec": t,
            "transcript": analysis.transcript,
            "duration_sec": round(utterance_span, 2),
            "word_count": analysis.word_count,
            "wpm": rolling_wpm,
            "segment_wpm": utterance_wpm,
            "wpm_window_sec": settings.wpm_window_sec,
            "fillers": analysis.fillers_found,
        }
        self.transcripts.append(segment_record)

        # Record fillers anchored to speech_start_sec
        for filler in analysis.fillers_found:
            filler_item = {"timestamp": speech_start_sec, "word": filler, "related_segment_id": segment_id}
            self.detected_fillers.append(filler_item)
            self.timeline_events.append({
                "time": speech_start_sec,
                "occurred_at_sec": speech_start_sec,
                "dispatched_at_sec": t,
                "type": "filler",
                "label": f'Từ đệm: "{filler}"',
                "detail": filler,
                "related_segment_id": segment_id,
            })

        # Evaluate real-time speech alerts
        alert_to_send = None

        analysis = analysis._replace(
            wpm=rolling_wpm,
            is_too_fast=window_words >= 4 and rolling_wpm > settings.wpm_fast_alert_threshold,
            is_too_slow=window_words >= 4 and rolling_wpm < settings.wpm_slow_alert_threshold,
        )
        if analysis.is_too_fast:
            self.timeline_events.append({
                "time": speech_start_sec,
                "occurred_at_sec": speech_start_sec,
                "dispatched_at_sec": t,
                "type": "wpm_fast",
                "label": f"Nói nhanh ({analysis.wpm} WPM)",
                "detail": f"{analysis.wpm} WPM (ngưỡng chuẩn {settings.target_wpm_min:.0f}–{settings.target_wpm_max:.0f})",
                "related_segment_id": segment_id,
            })
            alert_to_send = self.alert_engine.evaluate_alert(
                category="speech",
                code="WPM_TOO_FAST",
                message=f"Bạn đang nói hơi nhanh ({analysis.wpm} WPM). Hãy hít thở sâu và điều chỉnh lại nhịp nói nhé!",
                session_elapsed_sec=t,
            )

        elif analysis.is_too_slow:
            self.timeline_events.append({
                "time": speech_start_sec,
                "occurred_at_sec": speech_start_sec,
                "dispatched_at_sec": t,
                "type": "wpm_slow",
                "label": f"Nói chậm ({analysis.wpm} WPM)",
                "detail": f"{analysis.wpm} WPM (ngưỡng chuẩn {settings.target_wpm_min:.0f}–{settings.target_wpm_max:.0f})",
                "related_segment_id": segment_id,
            })
            alert_to_send = self.alert_engine.evaluate_alert(
                category="speech",
                code="WPM_TOO_SLOW",
                message=f"Tốc độ nói hiện tại đang hơi chậm ({analysis.wpm} WPM). Hãy duy trì sự tự tin và dứt khoát hơn!",
                session_elapsed_sec=t,
            )

        # Check filler density (e.g. 3 or more fillers in the segment)
        if len(analysis.fillers_found) >= 3 and not alert_to_send:
            alert_to_send = self.alert_engine.evaluate_alert(
                category="speech",
                code="FILLER_BURST",
                message="Bạn đang dùng một vài từ đệm liên tiếp. Hãy tạm dừng một giây để suy nghĩ thay vì đệm từ nhé!",
                session_elapsed_sec=t,
            )

        if alert_to_send:
            alert_to_send["related_segment_id"] = segment_id
            alert_to_send["occurred_at_sec"] = speech_start_sec
            alert_to_send["dispatched_at_sec"] = t

        return {
            "segment": segment_record,
            "alert": alert_to_send,
        }

    def record_stt_failure(
        self,
        segment_id: str,
        speech_start_sec: float,
        speech_end_sec: float,
        error_code: str = "STT_FAILED",
    ) -> dict[str, Any]:
        """Record an un-transcribed audio segment for N16/N18 data completeness."""
        t = round(self.elapsed_sec, 2)
        start_s = round(max(0.0, speech_start_sec), 2)
        end_s = round(max(start_s, speech_end_sec), 2)
        entry = {
            "segment_id": segment_id,
            "speech_start_sec": start_s,
            "speech_end_sec": end_s,
            "failed_at_sec": t,
            "error_code": error_code,
        }
        self.stt_failed_segments.append(entry)
        self.timeline_events.append({
            "time": start_s,
            "occurred_at_sec": start_s,
            "dispatched_at_sec": t,
            "type": "stt_failed",
            "label": "Không nhận dạng được đoạn âm thanh",
            "detail": f"Khoảng {start_s:.1f}s – {end_s:.1f}s bị gián đoạn khi xử lý giọng nói",
            "related_segment_id": segment_id,
        })
        return entry

    def record_system_issue(self, code: str, message: str, severity: str = "warning") -> dict[str, Any]:
        """Record a system/device issue on the session timeline (N17)."""
        t = round(self.elapsed_sec, 2)
        issue = {
            "time": t,
            "code": code,
            "message": message,
            "severity": severity,
        }
        self.system_issues.append(issue)
        self.timeline_events.append({
            "time": t,
            "occurred_at_sec": t,
            "dispatched_at_sec": t,
            "type": "system_issue",
            "label": f"Sự cố hệ thống ({code})",
            "detail": message,
        })
        return issue

    def record_vision_metric(
        self,
        is_deviated: bool,
        yaw: float,
        pitch: float,
        face_detected: bool,
        landmarks_reliable: bool = True,
        deviation_seconds: float | None = None,
        timestamp: float | None = None,
    ) -> dict[str, Any] | None:
        """Process incoming vision data from client MediaPipe.
        GATE: If face is lost or landmarks are unreliable (e.g. poor lighting),
        do not infer deviation and do not trigger alerts.
        SLIDING WINDOW: Alert only when accumulated deviation duration >= 5s out of 6s window.
        A single frame will NOT trigger the alert.
        """
        t = round(self.elapsed_sec if timestamp is None else timestamp, 2)

        # Gate check: Drop frame if face is missing or landmarks are not reliable
        if not face_detected or not landmarks_reliable:
            self.unmeasurable_vision_frames += 1
            if self.is_currently_deviated:
                self.is_currently_deviated = False
                self.deviation_started_at = None
            self.vision_window_history.clear()
            self.last_vision_sample_time = None
            self.last_vision_deviated = False
            return None

        self.total_vision_frames += 1

        if is_deviated:
            self.deviated_vision_frames += 1
            if not self.is_currently_deviated:
                self.is_currently_deviated = True
                self.deviation_started_at = t
        else:
            if self.is_currently_deviated:
                self.is_currently_deviated = False
                dev_duration = round(t - (self.deviation_started_at or t), 2)
                self.total_deviation_duration_sec += dev_duration
                self.deviation_started_at = None

        # Sliding window calculation (6.0s window, 5.0s trigger)
        window_duration = settings.deviation_window_sec
        trigger_duration = settings.deviation_trigger_sec

        if self.last_vision_sample_time is not None:
            dt = t - self.last_vision_sample_time
            if 0 < dt <= window_duration:
                self.vision_window_history.append((self.last_vision_sample_time, t, self.last_vision_deviated))
            else:
                self.vision_window_history.clear()

        self.last_vision_sample_time = t
        self.last_vision_deviated = is_deviated

        # Prune intervals outside [t - window_duration, t]
        window_start = t - window_duration
        self.vision_window_history = [
            (start, end, was_dev) for (start, end, was_dev) in self.vision_window_history if end > window_start
        ]

        accumulated_deviation_sec = 0.0
        for start, end, was_dev in self.vision_window_history:
            if was_dev:
                overlap_start = max(start, window_start)
                overlap_end = min(end, t)
                accumulated_deviation_sec += max(0.0, overlap_end - overlap_start)

        if deviation_seconds is not None:
            accumulated_deviation_sec = max(accumulated_deviation_sec, float(deviation_seconds))

        # Alert ONLY on sustained deviation (>= 5s in 6s window), never single frame
        if is_deviated and accumulated_deviation_sec >= trigger_duration:
            self.timeline_events.append({
                "time": t,
                "type": "vision_deviation",
                "label": "Hướng mặt lệch kéo dài",
                "detail": f"Yaw: {yaw:+.1f}°, Pitch: {pitch:+.1f}°, Lệch: {accumulated_deviation_sec:.1f}s/{window_duration:.0f}s",
            })
            return self.alert_engine.evaluate_alert(
                category="vision",
                code="HEAD_DEVIATED",
                message="Hãy hướng mặt về phía camera để duy trì tương tác tốt với người phỏng vấn nhé!",
                session_elapsed_sec=t,
            )
        return None

    def generate_summary(self) -> dict[str, Any]:
        """Generate full end-of-session report and metrics."""
        self.is_active = False
        total_session_duration = round(self.elapsed_sec, 1)

        # Candidate active answer duration: includes natural <=4s pauses within answers,
        # excludes AI reading questions, AI follow-up generation, and idle delays before/after speaking.
        answer_duration_sec = self.total_answer_duration_sec if self.total_answer_duration_sec > 0 else self.candidate_elapsed_sec
        answer_minutes = answer_duration_sec / 60.0
        avg_wpm = round(self.total_words_count / answer_minutes, 1) if answer_minutes > 0 else 0.0

        # Calculate Gaze / Facing ratio (None when no measurable frames exist - N18)
        has_vision = self.total_vision_frames > 0
        has_speech = self.total_words_count > 0 or len(self.transcripts) > 0
        if has_vision:
            contact_ratio: float | None = round((1.0 - (self.deviated_vision_frames / self.total_vision_frames)) * 100, 1)
        else:
            contact_ratio = None

        # Filler breakdown
        filler_counts = Counter(f["word"] for f in self.detected_fillers)
        total_fillers = len(self.detected_fillers)
        candidate_active_sec = max(self.candidate_elapsed_sec, self.total_speaking_duration_sec)
        filler_rate_per_min = round(total_fillers / (candidate_active_sec / 60.0), 1) if candidate_active_sec > 0 else 0.0
        filler_ratio_pct = round((total_fillers / self.total_words_count) * 100, 1) if self.total_words_count > 0 else None

        # Actionable recommendations based on metrics
        recommendations = []

        # Gate 1: Check minimum speech content (avoid false praise for tiny or empty utterances)
        has_adequate_speech = (self.total_words_count >= 15 and self.total_speaking_duration_sec >= 5.0)

        if not has_adequate_speech:
            if self.total_words_count == 0:
                recommendations.append("Chưa ghi nhận được âm thanh câu trả lời. Hãy kiểm tra microphone và luyện tập phát biểu rõ ràng hơn.")
            else:
                recommendations.append(
                    f"Chưa ghi nhận đủ nội dung câu trả lời (chỉ ghi nhận {self.total_words_count} từ). "
                    "Hãy luyện tập phát triển câu trả lời đầy đủ ý và trọn vẹn hơn."
                )
        else:
            # WPM pacing evaluation
            if avg_wpm < settings.target_wpm_min:
                recommendations.append(f"Tốc độ nói trung bình hơi chậm ({avg_wpm:.0f} WPM so với mức chuẩn {settings.target_wpm_min:.0f}-{settings.target_wpm_max:.0f} WPM). Hãy luyện tập diễn đạt dứt khoát và lưu loát hơn.")
            elif avg_wpm > settings.target_wpm_max:
                recommendations.append(f"Tốc độ nói hơi nhanh ({avg_wpm:.0f} WPM so với mức chuẩn {settings.target_wpm_min:.0f}-{settings.target_wpm_max:.0f} WPM). Hãy ngắt nghỉ hợp lý để người nghe dễ theo dõi ý tưởng.")
            else:
                recommendations.append(f"Tốc độ nói trung bình ổn định ({avg_wpm:.0f} WPM), duy trì nhịp độ tự tin này nhé.")

            # Filler evaluation based on percentage of total words
            filler_ratio = round((total_fillers / self.total_words_count) * 100, 1)
            if total_fillers > 0 and filler_ratio >= 10.0:
                most_common = ", ".join(f'"{k}" ({v} lần)' for k, v in filler_counts.most_common(2))
                recommendations.append(
                    f"Tỉ lệ từ đệm ngập ngừng khá cao ({filler_ratio}% tổng số từ, xuất hiện {total_fillers} lần: {most_common}). "
                    "Hãy tập thói quen tạm dừng im lặng (silent pause) thay vì phát ra âm đệm khi cần suy nghĩ."
                )
            elif total_fillers > 0 and filler_ratio >= 4.0:
                most_common = ", ".join(f'"{k}" ({v} lần)' for k, v in filler_counts.most_common(2))
                recommendations.append(
                    f"Bạn có sử dụng một vài từ đệm ngập ngừng ({total_fillers} lần: {most_common}). "
                    "Hãy lưu ý tiết chế để lời nói dứt khoát hơn."
                )
            else:
                recommendations.append("Mức độ dùng từ đệm được kiểm soát tốt (ít xuất hiện âm đệm ngập ngừng ừm/à).")

        # Camera facing ratio evaluation
        if self.total_vision_frames > 0:
            if contact_ratio < 75.0:
                recommendations.append(f"Tỉ lệ hướng mặt về camera đạt {contact_ratio}%. Bạn có xu hướng quay đầu đi chỗ khác khi suy nghĩ. Hãy cố gắng hướng mặt về phía ống kính để tạo cảm giác tự tin và kết nối.")
            else:
                recommendations.append(f"Khả năng duy trì hướng mặt về camera rất tốt ({contact_ratio}%). Tạo cảm giác chuyên nghiệp và tập trung.")
        else:
            recommendations.append("Không ghi nhận dữ liệu camera trong phiên.")

        # Include suppressed alert events in timeline for auditing
        for supp in self.alert_engine.suppressed_alerts:
            self.timeline_events.append({
                "time": supp["timestamp"],
                "type": "alert_suppressed",
                "label": f"Cảnh báo bị chặn ({supp['code']})",
                "detail": f"Lý do: {supp['reason']} - {supp['detail']}",
            })

        alerts_summary = {
            "total_dispatched": self.alert_engine.total_alerts_dispatched,
            "total_suppressed": len(self.alert_engine.suppressed_alerts),
            "cooldown_seconds": settings.cooldown_seconds,
            "max_alerts_per_period": settings.max_alerts_per_period,
            "alert_sound_enabled": settings.alert_sound_enabled,
            "dispatched": self.alert_engine.dispatched_alerts,
            "suppressed": self.alert_engine.suppressed_alerts,
        }

        # Sort transcripts by true speech occurrence time (N16)
        sorted_transcripts = sorted(
            self.transcripts,
            key=lambda x: x.get("speech_start_sec", x["timestamp"]),
        )

        # Data completeness metadata (N18: distinguish true 0 from unmeasured)
        data_completeness = {
            "has_speech": has_speech,
            "has_vision": has_vision,
            "stt_failed_count": len(self.stt_failed_segments),
            "stt_failed_segments": self.stt_failed_segments,
            "valid_vision_frames": self.total_vision_frames,
            "unmeasurable_vision_frames": self.unmeasurable_vision_frames,
            "is_partial": (len(self.stt_failed_segments) > 0) or (not has_vision) or (not has_speech),
        }

        return {
            "session_id": self.session_id,
            "mode": self.mode,
            "total_duration_sec": total_session_duration,
            "total_speaking_duration_sec": round(self.total_speaking_duration_sec, 1),
            "total_words_count": self.total_words_count,
            "average_wpm": avg_wpm if has_speech else None,
            "average_wpm_basis": "speaking_duration_weighted",
            "target_wpm_range": [settings.target_wpm_min, settings.target_wpm_max],
            "gaze_contact_percentage": contact_ratio,
            "fillers": {
                "total_count": total_fillers,
                "rate_per_min": filler_rate_per_min,
                "ratio_pct": filler_ratio_pct,
                "breakdown": dict(filler_counts),
                "instances": self.detected_fillers,
            },
            "transcripts": sorted_transcripts,
            "timeline_events": sorted(self.timeline_events, key=lambda x: x["time"]),
            "recommendations": recommendations,
            "alerts_summary": alerts_summary,
            "data_completeness": data_completeness,
        }
