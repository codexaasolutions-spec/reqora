FROM python:3.11-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 HF_HOME=/app/.cache EMBED_MODEL=sentence-transformers/all-MiniLM-L6-v2
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Download the model at build time so the service starts quickly and needs no internet at run time.
RUN python -c "import os; from sentence_transformers import SentenceTransformer; SentenceTransformer(os.environ['EMBED_MODEL'])"
COPY main.py .
EXPOSE 8000
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
