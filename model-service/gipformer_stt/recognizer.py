"""Load Gipformer Zipformer-RNNT through sherpa-onnx (ONNX Runtime CPU/CUDA)."""

from __future__ import annotations

import logging
from pathlib import Path
from huggingface_hub import hf_hub_download

logger = logging.getLogger("gipformer-stt")

REPO_IDS = {
    "1": "g-group-ai-lab/gipformer-68M-rnnt",
    "1.5": "g-group-ai-lab/gipformer1.5-68M-rnnt",
}

ONNX_FILES = {
    "fp32": {"encoder": "encoder.onnx", "decoder": "decoder.onnx", "joiner": "joiner.onnx"},
    "int8": {
        "encoder": "encoder.int8.onnx",
        "decoder": "decoder.int8.onnx",
        "joiner": "joiner.int8.onnx",
    },
}


def resolve_model_paths(*, version: str = "1.5", quantize: str = "fp32", model_dir: str | None = None) -> dict[str, str]:
    filenames = dict(ONNX_FILES[quantize], tokens="tokens.txt")
    if model_dir:
        directory = Path(model_dir).expanduser()
        missing = [name for name in filenames.values() if not (directory / name).is_file()]
        if missing:
            present = sorted(p.name for p in directory.iterdir()) if directory.is_dir() else []
            raise FileNotFoundError(
                f"STT weights missing in {directory}: {missing}. Present: {present or '(empty)'}."
            )
        return {key: str(directory / name) for key, name in filenames.items()}
    repo_id = REPO_IDS.get(version, REPO_IDS["1.5"])
    logger.info("Downloading Gipformer model weights from HuggingFace repo: %s", repo_id)
    return {
        key: hf_hub_download(repo_id=repo_id, filename=name) for key, name in filenames.items()
    }


def create_recognizer(
    paths: dict[str, str],
    *,
    provider: str = "cpu",
    num_threads: int = 4,
    decoding_method: str = "modified_beam_search",
):
    import sherpa_onnx

    return sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=paths["encoder"],
        decoder=paths["decoder"],
        joiner=paths["joiner"],
        tokens=paths["tokens"],
        num_threads=num_threads,
        sample_rate=16000,
        feature_dim=80,
        decoding_method=decoding_method,
        provider=provider,
    )


def transcribe_pcm(recognizer, samples, sample_rate: int = 16000) -> str:
    stream = recognizer.create_stream()
    stream.accept_waveform(sample_rate, samples)
    recognizer.decode_streams([stream])
    return (stream.result.text or "").strip()
