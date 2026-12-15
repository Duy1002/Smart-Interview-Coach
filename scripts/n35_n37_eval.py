"""Benchmark and validation CLI for HCI tasks N35, N36, and N37.

- N35: Validate ground-truth transcript CSV, consent metadata, WAV format, and
       canonical Vietnamese syllable counting rules matching SpeechMetricsCalculator.
- N36: Compute filler detection Precision/Recall/F1 and segment WPM MAE against
       either offline predictions JSON or a live /ws/session WebSocket replay.
- N37: Measure live WebSocket STT/dispatch/end-to-end alert latency (P50/P95)
       and record hardware/environment conditions.
"""

from __future__ import annotations

import argparse
import asyncio
import csv
import json
import math
import os
import platform
import re
import statistics
import sys
import time
import uuid
import wave
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.speech_metrics import SpeechMetricsCalculator, _WORD_SPLIT  # noqa: E402

REQUIRED_LABEL_COLUMNS = (
    "clip_id",
    "audio_relpath",
    "filler_labels",
)

DEFAULT_OUT_DIR = REPO_ROOT / "docs" / "evidence" / "n35-n37"


def tokenize_vietnamese_syllables(text: str) -> list[str]:
    """Split Vietnamese text into normalized syllable tokens matching SpeechMetricsCalculator."""
    cleaned = text.strip().lower()
    if not cleaned:
        return []
    return [tok for tok in _WORD_SPLIT.split(cleaned) if tok]


def parse_filler_labels(raw: str) -> list[str]:
    """Parse semicolon- or comma-delimited filler labels into normalized lowercase items."""
    if not raw or not raw.strip():
        return []
    return [item.strip().lower() for item in re.split(r"[;,]+", raw) if item.strip()]


def parse_filler_spec(raw: str) -> tuple[list[str], int | None]:
    """Parse either an integer filler count ('0', '1', ...) or explicit filler tokens."""
    text = (raw or "").strip()
    if not text:
        return [], None
    if re.fullmatch(r"\d+", text):
        return [], int(text)
    return parse_filler_labels(text), None


def token_error_rate(reference: str, hypothesis: str) -> float:
    """Compute Levenshtein token error rate over normalized syllable tokens."""
    ref = tokenize_vietnamese_syllables(reference)
    hyp = tokenize_vietnamese_syllables(hypothesis)
    if not ref:
        return 0.0 if not hyp else 1.0
    row = list(range(len(hyp) + 1))
    for i, r_tok in enumerate(ref, 1):
        current = [i]
        for j, h_tok in enumerate(hyp, 1):
            current.append(min(current[-1] + 1, row[j] + 1, row[j - 1] + (r_tok != h_tok)))
        row = current
    return round(row[-1] / len(ref), 4)


def load_labels_csv(
    csv_path: Path,
    audio_dir: Path | None = None,
    default_consent_id: str | None = None,
) -> tuple[list[dict[str, Any]], list[str]]:
    """Load and validate an N35 ground-truth labels CSV file."""
    errors: list[str] = []
    rows: list[dict[str, Any]] = []

    if not csv_path.exists():
        return [], [f"Labels file not found: {csv_path}"]

    with csv_path.open("r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        fieldnames = reader.fieldnames or []
        missing_cols = [col for col in REQUIRED_LABEL_COLUMNS if col not in fieldnames]
        if missing_cols:
            return [], [f"Missing required CSV columns: {', '.join(missing_cols)}"]

        seen_ids: set[str] = set()
        for line_no, raw in enumerate(reader, start=2):
            clip_id = (raw.get("clip_id") or "").strip()
            if not clip_id:
                errors.append(f"Line {line_no}: empty clip_id")
                continue
            if clip_id in seen_ids:
                errors.append(f"Line {line_no}: duplicate clip_id '{clip_id}'")
                continue
            seen_ids.add(clip_id)

            consent_id = (raw.get("consent_id") or "").strip() or (default_consent_id or "").strip()
            if not consent_id:
                errors.append(f"Line {line_no} ({clip_id}): missing consent_id (fill column or pass --consent-id)")

            raw_active = (raw.get("active_speech_sec") or "").strip()
            active_speech_sec: float | None = None
            if raw_active:
                try:
                    active_speech_sec = float(raw_active)
                    if active_speech_sec <= 0:
                        raise ValueError
                except ValueError:
                    errors.append(f"Line {line_no} ({clip_id}): active_speech_sec must be > 0")
                    continue

            transcript = (raw.get("ground_truth_transcript") or "").strip()

            audio_relpath = (raw.get("audio_relpath") or "").strip()
            wav_duration_sec: float | None = None
            if audio_dir is not None:
                wav_path = audio_dir / audio_relpath
                if not audio_relpath or not wav_path.exists():
                    errors.append(f"Line {line_no} ({clip_id}): missing audio file '{wav_path}'")
                else:
                    wav_err, wav_duration_sec = inspect_wav_pcm16_16k(wav_path)
                    if wav_err:
                        errors.append(f"Line {line_no} ({clip_id}): {wav_err}")

            tokens = tokenize_vietnamese_syllables(transcript)
            fillers, filler_count_override = parse_filler_spec(raw.get("filler_labels") or "")
            gt_wpm = (
                round(len(tokens) / (wav_duration_sec / 60.0), 1)
                if tokens and wav_duration_sec and wav_duration_sec > 0
                else (
                    round(len(tokens) / (active_speech_sec / 60.0), 1)
                    if tokens and active_speech_sec and active_speech_sec > 0
                    else None
                )
            )

            rows.append({
                "clip_id": clip_id,
                "audio_relpath": audio_relpath,
                "consent_id": consent_id,
                "active_speech_sec": active_speech_sec,
                "wav_duration_sec": wav_duration_sec,
                "ground_truth_transcript": transcript,
                "ground_truth_word_count": len(tokens),
                "ground_truth_wpm": gt_wpm,
                "filler_labels": fillers,
                "filler_count": filler_count_override if filler_count_override is not None else len(fillers),
                "filler_label_mode": "count" if filler_count_override is not None else "tokens",
                "expected_alert_condition": (raw.get("expected_alert_condition") or "NONE").strip() or "NONE",
                "notes": (raw.get("notes") or "").strip(),
            })

    if not rows and not errors:
        errors.append("Labels CSV contains no data rows.")
    return rows, errors


def inspect_wav_pcm16_16k(wav_path: Path) -> tuple[str | None, float | None]:
    """Verify WAV is 16 kHz, 16-bit PCM mono and return duration in seconds."""
    try:
        with wave.open(str(wav_path), "rb") as wf:
            channels = wf.getnchannels()
            sample_width = wf.getsampwidth()
            sample_rate = wf.getframerate()
            frames = wf.getnframes()
            if channels != 1 or sample_width != 2 or sample_rate != 16000:
                return (
                    f"expected 16kHz/16-bit/mono WAV, got {sample_rate}Hz/{sample_width * 8}-bit/{channels}ch",
                    None,
                )
            return None, round(frames / sample_rate, 3)
    except (wave.Error, OSError) as exc:
        return f"invalid WAV file ({exc})", None


def read_wav_pcm16_bytes(wav_path: Path) -> bytes:
    """Read raw PCM16 mono 16kHz audio frames from a validated WAV file."""
    err, _ = inspect_wav_pcm16_16k(wav_path)
    if err:
        raise ValueError(f"{wav_path}: {err}")
    with wave.open(str(wav_path), "rb") as wf:
        return wf.readframes(wf.getnframes())


def compute_multiset_prf(
    truth_items: list[list[str]],
    pred_items: list[list[str]],
) -> dict[str, Any]:
    """Compute micro-averaged Precision, Recall, and F1 over per-clip multisets."""
    tp = fp = fn = 0
    for truth, pred in zip(truth_items, pred_items):
        t_counts = Counter(x.strip().lower() for x in truth if x.strip())
        p_counts = Counter(x.strip().lower() for x in pred if x.strip())
        all_keys = set(t_counts) | set(p_counts)
        for key in all_keys:
            matched = min(t_counts[key], p_counts[key])
            tp += matched
            fp += max(0, p_counts[key] - matched)
            fn += max(0, t_counts[key] - matched)

    precision = round(tp / (tp + fp), 4) if (tp + fp) > 0 else (1.0 if fn == 0 else 0.0)
    recall = round(tp / (tp + fn), 4) if (tp + fn) > 0 else (1.0 if fp == 0 else 0.0)
    f1 = round(2 * precision * recall / (precision + recall), 4) if (precision + recall) > 0 else 0.0
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "precision": precision,
        "recall": recall,
        "f1": f1,
    }


def compute_count_prf(truth_counts: list[int], pred_counts: list[int]) -> dict[str, Any]:
    """Compute micro-averaged Precision, Recall, and F1 from per-clip filler counts."""
    tp = fp = fn = 0
    for t_cnt, p_cnt in zip(truth_counts, pred_counts):
        matched = min(t_cnt, p_cnt)
        tp += matched
        fp += max(0, p_cnt - matched)
        fn += max(0, t_cnt - matched)

    precision = round(tp / (tp + fp), 4) if (tp + fp) > 0 else (1.0 if fn == 0 else 0.0)
    recall = round(tp / (tp + fn), 4) if (tp + fn) > 0 else (1.0 if fp == 0 else 0.0)
    f1 = round(2 * precision * recall / (precision + recall), 4) if (precision + recall) > 0 else 0.0
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "precision": precision,
        "recall": recall,
        "f1": f1,
    }


def evaluate_n36_records(
    labels: list[dict[str, Any]],
    predictions_by_clip: dict[str, dict[str, Any]],
    calculator: SpeechMetricsCalculator | None = None,
) -> dict[str, Any]:
    """Compute N36 filler P/R/F1 (end-to-end and rule-only) and WPM MAE."""
    calc = calculator or SpeechMetricsCalculator()
    use_count_mode = any(row.get("filler_label_mode") == "count" for row in labels)
    truth_fillers_all: list[list[str]] = []
    pred_fillers_all: list[list[str]] = []
    truth_counts_all: list[int] = []
    pred_counts_all: list[int] = []
    rule_only_truth_all: list[list[str]] = []
    rule_only_truth_counts: list[int] = []
    rule_only_fillers_all: list[list[str]] = []

    wpm_errors: list[float] = []
    speaking_dur_errors: list[float] = []
    ters: list[float] = []
    unmeasured_wpm_clips: list[str] = []
    per_clip: list[dict[str, Any]] = []

    for row in labels:
        clip_id = row["clip_id"]
        pred = predictions_by_clip.get(clip_id)
        if pred is None:
            raise KeyError(f"Missing prediction for clip_id '{clip_id}'")

        pred_transcript = (pred.get("transcript") or "").strip()
        pred_fillers = [str(f).strip().lower() for f in (pred.get("fillers") or []) if str(f).strip()]
        pred_word_count = pred.get("word_count")
        wav_dur = row.get("wav_duration_sec")
        if isinstance(pred_word_count, int) and wav_dur and wav_dur > 0 and pred.get("average_wpm") is not None:
            pred_wpm = round(pred_word_count / (wav_dur / 60.0), 1)
        else:
            pred_wpm = pred.get("average_wpm")
        pred_speaking_sec = pred.get("speaking_duration_sec")

        # Isolate rule-matcher accuracy when ground-truth transcript is provided.
        has_gt_text = bool(row["ground_truth_transcript"])
        truth_count = row.get("filler_count", len(row["filler_labels"]))
        if has_gt_text:
            rule_only_fillers = calc.analyze_segment(
                row["ground_truth_transcript"],
                row["active_speech_sec"] or 1.0,
            ).fillers_found
            rule_only_truth_all.append(row["filler_labels"])
            rule_only_truth_counts.append(truth_count)
            rule_only_fillers_all.append(rule_only_fillers)
            ter: float | None = token_error_rate(row["ground_truth_transcript"], pred_transcript)
            ters.append(ter)
        else:
            rule_only_fillers = []
            ter = None

        truth_fillers_all.append(row["filler_labels"])
        pred_fillers_all.append(pred_fillers)
        truth_counts_all.append(truth_count)
        pred_counts_all.append(len(pred_fillers))

        wpm_abs_err: float | None = None
        if (
            row["ground_truth_wpm"] is not None
            and isinstance(pred_wpm, (int, float))
            and not math.isnan(float(pred_wpm))
        ):
            wpm_abs_err = round(abs(float(pred_wpm) - row["ground_truth_wpm"]), 2)
            wpm_errors.append(wpm_abs_err)
        elif row["ground_truth_wpm"] is not None:
            unmeasured_wpm_clips.append(clip_id)

        dur_abs_err: float | None = None
        if row["active_speech_sec"] is not None and isinstance(pred_speaking_sec, (int, float)):
            dur_abs_err = round(abs(float(pred_speaking_sec) - row["active_speech_sec"]), 3)
            speaking_dur_errors.append(dur_abs_err)

        clip_prf = (
            compute_count_prf([truth_count], [len(pred_fillers)])
            if use_count_mode
            else compute_multiset_prf([row["filler_labels"]], [pred_fillers])
        )
        per_clip.append({
            "clip_id": clip_id,
            "ground_truth_wpm": row["ground_truth_wpm"],
            "predicted_wpm": pred_wpm,
            "predicted_transcript": pred_transcript,
            "wpm_abs_error": wpm_abs_err,
            "active_speech_sec": row["active_speech_sec"],
            "predicted_speaking_sec": pred_speaking_sec,
            "speaking_sec_abs_error": dur_abs_err,
            "token_error_rate": ter,
            "truth_filler_count": truth_count,
            "truth_fillers": row["filler_labels"],
            "pred_fillers": pred_fillers,
            "rule_only_fillers": rule_only_fillers,
            "filler_tp": clip_prf["tp"],
            "filler_fp": clip_prf["fp"],
            "filler_fn": clip_prf["fn"],
        })

    e2e_prf = (
        compute_count_prf(truth_counts_all, pred_counts_all)
        if use_count_mode
        else compute_multiset_prf(truth_fillers_all, pred_fillers_all)
    )
    return {
        "clip_count": len(labels),
        "filler_matching_mode": "count_per_clip" if use_count_mode else "exact_token_multiset",
        "measured_wpm_clips": len(wpm_errors),
        "unmeasured_wpm_clips": unmeasured_wpm_clips,
        "filler_end_to_end": e2e_prf,
        "filler_rule_on_ground_truth": (
            (
                compute_count_prf(rule_only_truth_counts, [len(x) for x in rule_only_fillers_all])
                if use_count_mode
                else compute_multiset_prf(rule_only_truth_all, rule_only_fillers_all)
            )
            if rule_only_fillers_all
            else None
        ),
        "wpm_mae": round(statistics.fmean(wpm_errors), 2) if wpm_errors else None,
        "speaking_sec_mae": round(statistics.fmean(speaking_dur_errors), 3) if speaking_dur_errors else None,
        "mean_token_error_rate": round(statistics.fmean(ters), 4) if ters else None,
        "per_clip": per_clip,
    }


def compute_percentile(values: list[float], percentile: float) -> float | None:
    """Compute linear-interpolated percentile (0-100) for a non-empty float list."""
    if not values:
        return None
    ordered = sorted(values)
    if len(ordered) == 1:
        return round(ordered[0], 2)
    rank = (percentile / 100.0) * (len(ordered) - 1)
    low = math.floor(rank)
    high = math.ceil(rank)
    if low == high:
        return round(ordered[low], 2)
    fraction = rank - low
    return round(ordered[low] + fraction * (ordered[high] - ordered[low]), 2)


def summarize_latencies(samples_ms: list[float]) -> dict[str, Any]:
    """Return count, min, P50, P95, max, and mean latency in milliseconds."""
    if not samples_ms:
        return {"count": 0, "min_ms": None, "p50_ms": None, "p95_ms": None, "max_ms": None, "mean_ms": None}
    return {
        "count": len(samples_ms),
        "min_ms": round(min(samples_ms), 2),
        "p50_ms": compute_percentile(samples_ms, 50.0),
        "p95_ms": compute_percentile(samples_ms, 95.0),
        "max_ms": round(max(samples_ms), 2),
        "mean_ms": round(statistics.fmean(samples_ms), 2),
    }


async def replay_ws_session(
    ws_url: str,
    pcm_bytes: bytes,
    mode: str = "A",
    chunk_bytes: int = 4096,
    summary_timeout_sec: float = 35.0,
) -> dict[str, Any]:
    """Stream PCM16 mono 16kHz audio over /ws/session and collect timing + summary."""
    try:
        import websockets  # local import so offline validation/tests work without websockets
    except ImportError as exc:
        raise RuntimeError("Live WebSocket replay requires the 'websockets' package.") from exc

    sid = str(uuid.uuid4())
    t_first_partial_ms: float | None = None
    t_summary_ms: float | None = None
    speech_end_to_final_ms: list[float] = []
    trigger_to_alert_ms: list[float] = []
    backend_alert_lags_ms: list[float] = []
    backend_stt_lags_ms: list[float] = []
    final_speech_end_by_seg: dict[str, float] = {}
    errors: list[dict[str, Any]] = []
    summary_data: dict[str, Any] = {}

    async with websockets.connect(ws_url) as ws:
        async def send_envelope(msg_type: str, data: dict[str, Any]) -> None:
            await ws.send(json.dumps({
                "type": msg_type,
                "session_id": sid,
                "timestamp_ms": int(time.time() * 1000),
                "data": data,
            }))

        await send_envelope("start_session", {"mode": mode})
        started = json.loads(await asyncio.wait_for(ws.recv(), timeout=10.0))
        if started.get("type") != "session_started":
            raise RuntimeError(f"Expected session_started, got: {started}")
        t_session_started_ms = time.perf_counter() * 1000.0

        async def receiver() -> dict[str, Any]:
            nonlocal t_first_partial_ms, t_summary_ms
            while True:
                msg = json.loads(await ws.recv())
                now_ms = time.perf_counter() * 1000.0
                client_elapsed_ms = now_ms - t_session_started_ms
                mtype = msg.get("type")
                data = msg.get("data") or {}
                if mtype == "speech_segment":
                    if data.get("is_final"):
                        end_sec = data.get("speech_end_sec")
                        proc_sec = data.get("processed_at_sec")
                        seg_id = data.get("segment_id")
                        if isinstance(end_sec, (int, float)):
                            if isinstance(seg_id, str):
                                final_speech_end_by_seg[seg_id] = float(end_sec)
                            speech_end_to_final_ms.append(round(max(0.0, client_elapsed_ms - float(end_sec) * 1000.0), 2))
                        if isinstance(end_sec, (int, float)) and isinstance(proc_sec, (int, float)):
                            backend_stt_lags_ms.append(round((float(proc_sec) - float(end_sec)) * 1000.0, 2))
                    elif t_first_partial_ms is None:
                        t_first_partial_ms = now_ms
                elif mtype == "realtime_alert":
                    occ = data.get("occurred_at_sec")
                    disp = data.get("dispatched_at_sec")
                    rel_seg = data.get("related_segment_id")
                    trigger_sec = final_speech_end_by_seg.get(rel_seg) if isinstance(rel_seg, str) else None
                    if trigger_sec is None and isinstance(occ, (int, float)):
                        trigger_sec = float(occ)
                    if trigger_sec is not None:
                        trigger_to_alert_ms.append(round(max(0.0, client_elapsed_ms - trigger_sec * 1000.0), 2))
                    if isinstance(occ, (int, float)) and isinstance(disp, (int, float)):
                        backend_alert_lags_ms.append(round((float(disp) - float(occ)) * 1000.0, 2))
                elif mtype == "error":
                    errors.append(data)
                elif mtype == "session_summary":
                    t_summary_ms = now_ms
                    return data

        recv_task = asyncio.create_task(receiver())
        try:
            # Pad 0.5s leading and 1.0s trailing silence to match pipeline endpointing.
            padded = bytes(16000) + pcm_bytes + bytes(32000)
            t_stream_start_ms = time.perf_counter() * 1000.0

            for offset in range(0, len(padded), chunk_bytes):
                chunk = padded[offset:offset + chunk_bytes]
                await asyncio.sleep(len(chunk) / 32000.0)
                await send_envelope("audio_chunk", {
                    "encoding": "pcm_s16le",
                    "sample_rate_hz": 16000,
                    "channels": 1,
                    "byte_length": len(chunk),
                })
                await ws.send(chunk)

            t_stop_sent_ms = time.perf_counter() * 1000.0
            await send_envelope("stop_session", {})
            summary_data = await asyncio.wait_for(recv_task, timeout=summary_timeout_sec)
        finally:
            if not recv_task.done():
                recv_task.cancel()

    return {
        "summary": summary_data,
        "errors": errors,
        "timings": {
            "first_partial_from_stream_start_ms": (
                round(t_first_partial_ms - t_stream_start_ms, 2) if t_first_partial_ms is not None else None
            ),
            "speech_end_to_final_ms": speech_end_to_final_ms,
            "trigger_to_alert_ms": trigger_to_alert_ms,
            "stop_to_summary_ms": (
                round(t_summary_ms - t_stop_sent_ms, 2) if t_summary_ms is not None else None
            ),
            "backend_stt_lags_ms": backend_stt_lags_ms,
            "backend_alert_lags_ms": backend_alert_lags_ms,
        },
    }


def format_n36_markdown(report: dict[str, Any]) -> str:
    """Format N36 evaluation metrics as a Markdown summary table."""
    e2e = report["filler_end_to_end"]
    rule = report["filler_rule_on_ground_truth"]
    rule_f1 = f"{rule['f1']:.4f}" if rule is not None else "N/A (no ground-truth text)"
    lines = [
        "# N36 — Filler F1 & WPM MAE Report",
        "",
        f"- Generated at: `{report['generated_at']}`",
        f"- Clips evaluated: `{report['clip_count']}` (WPM measured: `{report['measured_wpm_clips']}`, filler matching: `{report.get('filler_matching_mode', 'exact_token_multiset')}`)",
        "",
        "## Summary Metrics",
        "",
        "| Metric | Value |",
        "| --- | ---: |",
        f"| Filler Precision (End-to-End) | {e2e['precision']:.4f} |",
        f"| Filler Recall (End-to-End) | {e2e['recall']:.4f} |",
        f"| Filler F1 (End-to-End) | {e2e['f1']:.4f} |",
        f"| Filler F1 (Rule on Ground-Truth Text) | {rule_f1} |",
        f"| Segment WPM MAE | {report['wpm_mae'] if report['wpm_mae'] is not None else 'N/A'} |",
        f"| Active Speech Duration MAE (sec) | {report['speaking_sec_mae'] if report['speaking_sec_mae'] is not None else 'N/A'} |",
        f"| Mean Token Error Rate (TER) | {report['mean_token_error_rate'] if report['mean_token_error_rate'] is not None else 'N/A'} |",
        "",
        "## Per-Clip Breakdown",
        "",
        "| Clip | GT WPM | Pred WPM | WPM Err | TER | Filler TP/FP/FN |",
        "| --- | ---: | ---: | ---: | ---: | --- |",
    ]
    for c in report["per_clip"]:
        pred_wpm = c["predicted_wpm"] if c["predicted_wpm"] is not None else "N/A"
        wpm_err = c["wpm_abs_error"] if c["wpm_abs_error"] is not None else "N/A"
        lines.append(
            f"| `{c['clip_id']}` | {c['ground_truth_wpm']} | {pred_wpm} | {wpm_err} | "
            f"{c['token_error_rate']} | {c['filler_tp']}/{c['filler_fp']}/{c['filler_fn']} |"
        )
    return "\n".join(lines) + "\n"


def format_n37_markdown(report: dict[str, Any]) -> str:
    """Format N37 latency benchmark results as a Markdown summary."""
    hw = report["hardware"]
    lines = [
        "# N37 — Audio & Alert End-to-End Latency Report",
        "",
        f"- Generated at: `{report['generated_at']}`",
        f"- Target WebSocket: `{report['ws_url']}` (`runs={report['runs']}`, `mode={report['mode']}`)",
        f"- Machine: `{hw['platform']}` | CPU: `{hw['processor']}` ({hw['cpu_count']} cores) | Python `{hw['python_version']}`",
        "",
        "| Stage | Count | Min (ms) | P50 (ms) | P95 (ms) | Max (ms) |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for label, key in (
        ("Client speech-end to final transcript", "speech_end_to_final_ms"),
        ("Client trigger speech-end to alert", "trigger_to_alert_ms"),
        ("Stop session to summary", "stop_to_summary_ms"),
        ("Backend STT lag (processed - speech_end)", "backend_stt_lags_ms"),
        ("Backend alert lag (dispatched - occurred)", "backend_alert_lags_ms"),
    ):
        stat = report["latencies"][key]
        lines.append(
            f"| {label} | {stat['count']} | {stat['min_ms']} | {stat['p50_ms']} | {stat['p95_ms']} | {stat['max_ms']} |"
        )
    return "\n".join(lines) + "\n"


def write_outputs(out_dir: Path, prefix: str, payload: dict[str, Any], markdown: str) -> None:
    """Write JSON and Markdown output files to the target directory."""
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / f"{prefix}.json").write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    (out_dir / f"{prefix}.md").write_text(markdown, encoding="utf-8")


def cmd_validate_labels(args: argparse.Namespace) -> int:
    audio_dir = Path(args.audio_dir) if args.audio_dir else None
    rows, errors = load_labels_csv(Path(args.labels), audio_dir=audio_dir, default_consent_id=args.consent_id)
    if errors:
        for err in errors:
            print(f"ERROR: {err}", file=sys.stderr)
        return 1
    total_sec = round(sum((r["active_speech_sec"] or 0.0) for r in rows), 2)
    total_fillers = sum(r.get("filler_count", len(r["filler_labels"])) for r in rows)
    with_text = sum(1 for r in rows if r["ground_truth_transcript"])
    print(f"LABELS OK: {len(rows)} clip(s), {total_sec}s active speech, {total_fillers} filler label(s), {with_text} with transcript.")
    return 0


def cmd_eval_n36(args: argparse.Namespace) -> int:
    audio_dir = Path(args.audio_dir) if args.audio_dir else None
    labels, errors = load_labels_csv(Path(args.labels), audio_dir=audio_dir, default_consent_id=args.consent_id)
    if errors:
        for err in errors:
            print(f"ERROR: {err}", file=sys.stderr)
        return 1

    predictions: dict[str, dict[str, Any]] = {}
    if args.predictions:
        raw_preds = json.loads(Path(args.predictions).read_text(encoding="utf-8"))
        predictions = raw_preds if isinstance(raw_preds, dict) else {p["clip_id"]: p for p in raw_preds}
    else:
        if not audio_dir:
            print("ERROR: --audio-dir is required for live WebSocket replay.", file=sys.stderr)
            return 1
        for row in labels:
            pcm = read_wav_pcm16_bytes(audio_dir / row["audio_relpath"])
            replay = asyncio.run(replay_ws_session(args.ws_url, pcm, mode="A"))
            summary = replay["summary"]
            transcript_text = " ".join(s.get("transcript", "") for s in summary.get("transcripts", [])).strip()
            instances = summary.get("fillers", {}).get("instances") or summary.get("detected_fillers") or []
            fillers = [f.get("word", "") for f in instances if f.get("word")]
            if not fillers and summary.get("fillers", {}).get("breakdown"):
                for word, count in summary["fillers"]["breakdown"].items():
                    fillers.extend([word] * int(count))
            predictions[row["clip_id"]] = {
                "transcript": transcript_text,
                "word_count": summary.get("total_words_count"),
                "average_wpm": summary.get("average_wpm"),
                "speaking_duration_sec": summary.get("total_speaking_duration_sec"),
                "fillers": fillers,
            }

    report = evaluate_n36_records(labels, predictions)
    report["generated_at"] = datetime.now(timezone.utc).isoformat()
    md = format_n36_markdown(report)
    write_outputs(Path(args.out_dir), "n36-report", report, md)
    print(md)
    return 0


def cmd_bench_n37(args: argparse.Namespace) -> int:
    pcm = read_wav_pcm16_bytes(Path(args.audio))
    first_partial: list[float] = []
    speech_end_to_final: list[float] = []
    trigger_to_alert: list[float] = []
    stop_summary: list[float] = []
    stt_lags: list[float] = []
    alert_lags: list[float] = []
    run_errors: list[dict[str, Any]] = []

    for _ in range(args.runs):
        res = asyncio.run(replay_ws_session(args.ws_url, pcm, mode=args.mode))
        timings = res["timings"]
        if timings["first_partial_from_stream_start_ms"] is not None:
            first_partial.append(timings["first_partial_from_stream_start_ms"])
        speech_end_to_final.extend(timings["speech_end_to_final_ms"])
        trigger_to_alert.extend(timings["trigger_to_alert_ms"])
        if timings["stop_to_summary_ms"] is not None:
            stop_summary.append(timings["stop_to_summary_ms"])
        stt_lags.extend(timings["backend_stt_lags_ms"])
        alert_lags.extend(timings["backend_alert_lags_ms"])
        if res["errors"]:
            run_errors.extend(res["errors"])

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "ws_url": args.ws_url,
        "runs": args.runs,
        "mode": args.mode,
        "hardware": {
            "platform": platform.platform(),
            "processor": platform.processor() or "unknown",
            "cpu_count": os.cpu_count(),
            "python_version": platform.python_version(),
        },
        "latencies": {
            "first_partial_from_stream_start_ms": summarize_latencies(first_partial),
            "speech_end_to_final_ms": summarize_latencies(speech_end_to_final),
            "trigger_to_alert_ms": summarize_latencies(trigger_to_alert),
            "stop_to_summary_ms": summarize_latencies(stop_summary),
            "backend_stt_lags_ms": summarize_latencies(stt_lags),
            "backend_alert_lags_ms": summarize_latencies(alert_lags),
        },
        "errors": run_errors,
    }
    md = format_n37_markdown(report)
    write_outputs(Path(args.out_dir), "n37-latency", report, md)
    print(md)
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="N35-N37 Speech & Latency Evaluation Tool")
    sub = parser.add_subparsers(dest="command", required=True)

    p_val = sub.add_parser("validate-labels", help="Validate N35 ground-truth labels CSV (and optional WAV dir)")
    p_val.add_argument("--labels", required=True, help="Path to N35 labels CSV")
    p_val.add_argument("--audio-dir", help="Optional directory containing WAV clips")
    p_val.add_argument("--consent-id", help="Fallback consent ID applied to rows with empty consent_id")
    p_val.set_defaults(func=cmd_validate_labels)

    p_n36 = sub.add_parser("eval-n36", help="Compute N36 filler P/R/F1 and WPM MAE")
    p_n36.add_argument("--labels", required=True, help="Path to N35 labels CSV")
    p_n36.add_argument("--audio-dir", help="Directory with consented 16kHz PCM16 mono WAV files")
    p_n36.add_argument("--consent-id", help="Fallback consent ID applied to rows with empty consent_id")
    p_n36.add_argument("--predictions", help="Optional offline predictions JSON instead of live WebSocket")
    p_n36.add_argument("--ws-url", default="ws://127.0.0.1:8008/ws/session", help="Backend WebSocket URL")
    p_n36.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR), help="Output directory (gitignored by default)")
    p_n36.set_defaults(func=cmd_eval_n36)

    p_n37 = sub.add_parser("bench-n37", help="Measure N37 P50/P95 end-to-end WebSocket latency")
    p_n37.add_argument("--audio", required=True, help="Consented 16kHz PCM16 mono WAV clip to replay")
    p_n37.add_argument("--runs", type=int, default=5, help="Number of repeated runs")
    p_n37.add_argument("--mode", default="B", choices=("A", "B"), help="Session mode (B enables realtime alerts)")
    p_n37.add_argument("--ws-url", default="ws://127.0.0.1:8008/ws/session", help="Backend WebSocket URL")
    p_n37.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR), help="Output directory (gitignored by default)")
    p_n37.set_defaults(func=cmd_bench_n37)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
