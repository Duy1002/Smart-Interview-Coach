import csv
import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = REPO_ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from n35_n37_eval import (  # noqa: E402
    compute_percentile,
    evaluate_n36_records,
    load_labels_csv,
    summarize_latencies,
    tokenize_vietnamese_syllables,
)


class TestN35N37Eval(unittest.TestCase):
    def test_vietnamese_syllable_tokenization_matches_speech_metrics(self):
        tokens = tokenize_vietnamese_syllables("Tôi tên là Dũng, ừm... sinh viên năm cuối!")
        self.assertEqual(tokens, ["tôi", "tên", "là", "dũng", "ừm", "sinh", "viên", "năm", "cuối"])

    def test_validate_labels_requires_consent_and_positive_duration(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / "labels.csv"
            with csv_path.open("w", encoding="utf-8", newline="") as fh:
                writer = csv.writer(fh)
                writer.writerow([
                    "clip_id", "audio_relpath", "consent_id", "active_speech_sec",
                    "ground_truth_transcript", "filler_labels",
                ])
                writer.writerow(["clip_01", "clip_01.wav", "", "0", "xin chào", ""])
            rows, errors = load_labels_csv(csv_path)
            self.assertEqual(len(rows), 0)
            self.assertTrue(any("consent_id" in e for e in errors))
            self.assertTrue(any("active_speech_sec" in e for e in errors))

    def test_n36_filler_prf_and_wpm_mae(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / "labels.csv"
            with csv_path.open("w", encoding="utf-8", newline="") as fh:
                writer = csv.writer(fh)
                writer.writerow([
                    "clip_id", "audio_relpath", "consent_id", "active_speech_sec",
                    "ground_truth_transcript", "filler_labels",
                ])
                # 6 syllables / 3.0s = 120.0 WPM; fillers: ừm, à
                writer.writerow(["c1", "c1.wav", "CONSENT-01", "3.0", "tôi ừm tên là à dũng", "ừm;à"])
                # 4 syllables / 2.0s = 120.0 WPM; filler: ờ
                writer.writerow(["c2", "c2.wav", "CONSENT-01", "2.0", "xin chào ờ bạn", "ờ"])
                # Unmeasured WPM case
                writer.writerow(["c3", "c3.wav", "CONSENT-01", "2.0", "cảm ơn rất nhiều", ""])

            rows, errors = load_labels_csv(csv_path)
            self.assertEqual(errors, [])

            predictions = {
                # Exact filler match on c1, WPM off by 10.0
                "c1": {"transcript": "tôi ừm tên là à dũng", "average_wpm": 130.0, "fillers": ["ừm", "à"]},
                # Missed 'ờ', spurious 'ừ', WPM off by 20.0
                "c2": {"transcript": "xin chào ừ bạn", "average_wpm": 100.0, "fillers": ["ừ"]},
                # STT returned empty / unmeasured
                "c3": {"transcript": "", "average_wpm": None, "fillers": []},
            }
            report = evaluate_n36_records(rows, predictions)
            e2e = report["filler_end_to_end"]
            # TP=2 (ừm, à), FP=1 (ừ), FN=1 (ờ) -> P=2/3, R=2/3, F1=2/3
            self.assertEqual((e2e["tp"], e2e["fp"], e2e["fn"]), (2, 1, 1))
            self.assertAlmostEqual(e2e["f1"], 0.6667, places=4)
            # Rule matcher on ground truth text: TP=3, FP=0, FN=0 -> F1=1.0
            self.assertEqual(report["filler_rule_on_ground_truth"]["f1"], 1.0)
            # WPM MAE over c1 (10.0) and c2 (20.0) = 15.0; c3 tracked as unmeasured
            self.assertEqual(report["measured_wpm_clips"], 2)
            self.assertEqual(report["unmeasured_wpm_clips"], ["c3"])
            self.assertEqual(report["wpm_mae"], 15.0)

    def test_filler_only_csv_with_commas_and_default_consent(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / "labels.csv"
            with csv_path.open("w", encoding="utf-8", newline="") as fh:
                writer = csv.writer(fh)
                writer.writerow(["clip_id", "audio_relpath", "filler_labels"])
                writer.writerow(["c1", "c1.wav", "ừ, à, ờ"])
                writer.writerow(["c2", "c2.wav", ""])
            rows, errors = load_labels_csv(csv_path, default_consent_id="SELF-01")
            self.assertEqual(errors, [])
            self.assertEqual(rows[0]["filler_labels"], ["ừ", "à", "ờ"])
            self.assertEqual(rows[0]["consent_id"], "SELF-01")
            report = evaluate_n36_records(
                rows,
                {
                    "c1": {"transcript": "ừ à ờ", "average_wpm": None, "fillers": ["ừ", "à", "ờ"]},
                    "c2": {"transcript": "", "average_wpm": None, "fillers": []},
                },
            )
            self.assertEqual(report["filler_end_to_end"]["f1"], 1.0)
            self.assertIsNone(report["filler_rule_on_ground_truth"])
            self.assertIsNone(report["wpm_mae"])

    def test_count_mode_filler_labels(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / "labels.csv"
            with csv_path.open("w", encoding="utf-8", newline="") as fh:
                writer = csv.writer(fh)
                writer.writerow(["clip_id", "audio_relpath", "filler_labels", "ground_truth_transcript", "active_speech_sec"])
                writer.writerow(["c1", "c1.wav", "1", "ừm chào bạn", "1.5"])
                writer.writerow(["c2", "c2.wav", "0", "xin chào", "1.0"])
            rows, errors = load_labels_csv(csv_path, default_consent_id="SELF-01")
            self.assertEqual(errors, [])
            self.assertEqual(rows[0]["filler_count"], 1)
            self.assertEqual(rows[1]["filler_count"], 0)
            report = evaluate_n36_records(
                rows,
                {
                    "c1": {"transcript": "ừm chào bạn", "average_wpm": 120.0, "fillers": ["ừm"]},
                    "c2": {"transcript": "ừ chào", "average_wpm": 100.0, "fillers": ["ừ"]},
                },
            )
            self.assertEqual(report["filler_matching_mode"], "count_per_clip")
            self.assertEqual(report["filler_rule_on_ground_truth"]["f1"], 1.0)
            e2e = report["filler_end_to_end"]
            # TP=1 (c1), FP=1 (c2), FN=0 -> P=0.5, R=1.0, F1=0.6667
            self.assertEqual((e2e["tp"], e2e["fp"], e2e["fn"]), (1, 1, 0))
            self.assertAlmostEqual(e2e["f1"], 0.6667, places=4)

    def test_n37_percentile_and_latency_summary(self):
        samples = [100.0, 200.0, 300.0, 400.0, 500.0]
        summary = summarize_latencies(samples)
        self.assertEqual(summary["count"], 5)
        self.assertEqual(summary["min_ms"], 100.0)
        self.assertEqual(summary["p50_ms"], 300.0)
        self.assertEqual(summary["p95_ms"], 480.0)
        self.assertEqual(summary["max_ms"], 500.0)
        self.assertIsNone(compute_percentile([], 50.0))


if __name__ == "__main__":
    unittest.main()
