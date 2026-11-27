FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    MPLCONFIGDIR=/tmp/matplotlib \
    YOLO_CONFIG_DIR=/tmp/ultralytics \
    AI_DEVICE=cpu \
    AI_UPLOAD_DIR=/data/uploads \
    AI_RESULTS_DIR=/data/analysis_results \
    AI_EVIDENCE_DIR=/data/evidence

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt ./

# Install CPU-only PyTorch wheels so the image does not include unused CUDA libraries.
RUN pip install --no-cache-dir torch==2.15.0 torchvision==0.29.2 \
      --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements.txt

COPY . .

RUN mkdir -p /data/uploads /data/analysis_results /data/evidence

EXPOSE 7860

CMD ["sh", "-c", "uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
