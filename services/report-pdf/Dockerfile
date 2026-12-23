# PDF maker for the house-cost report. Build from this folder: docker build -t sahikaam-report-pdf:1 .
FROM python:3.13-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0 fontconfig && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir weasyprint==70.0
RUN useradd -m pdf
USER pdf
COPY server.py /app/server.py
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8080/health', timeout=4)"]
CMD ["python", "/app/server.py"]
