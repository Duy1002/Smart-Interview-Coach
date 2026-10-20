FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libsndfile1 \
    curl \
    git \
 && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir \
    fastapi>=0.115.0 \
    uvicorn[standard]>=0.32.0 \
    huggingface-hub>=0.20.0 \
    numpy>=1.20.0 \
    python-multipart>=0.0.9 \
    sherpa-onnx>=1.10.0 \
    soundfile>=0.12.0

COPY gipformer_stt /app/gipformer_stt
COPY pyproject.toml /app/

ENV STT_VERSION=1.5
ENV STT_QUANTIZE=fp32
ENV STT_PROVIDER=cpu
ENV STT_THREADS=4
ENV PYTHONUNBUFFERED=1

EXPOSE 8091

CMD ["uvicorn", "gipformer_stt.main:app", "--host", "0.0.0.0", "--port", "8091"]
