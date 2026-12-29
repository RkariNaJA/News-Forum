# News Forum on a host such as Northflank. See docs/DEVELOPER-GUIDE.md, "Run it on a host".
FROM python:3.13-slim

# TZ: Telegram's send times and "today" follow it. /data is the host's persistent volume.
ENV TZ=Asia/Bangkok PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 NEWS_NO_BROWSER=1 NEWS_DATA_DIR=/data
RUN apt-get update && apt-get install -y --no-install-recommends tzdata && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt requirements-pc.txt ./
RUN pip install --no-cache-dir -r requirements-pc.txt
RUN mkdir -p data/voices && python -m piper.download_voices --download-dir data/voices en_US-lessac-medium

COPY feeds.json .
COPY news news
COPY web web

# Passwords and keys are never in the image: set them, and NEWS_PUBLIC_HOST, as the host's runtime variables.
# Without NEWS_PUBLIC_HOST it listens inside the container only, so nothing is reachable.
EXPOSE 8770
CMD ["python", "-m", "news", "--no-browser"]
