"""REQORA AI service: sentence embeddings for semantic search and matching.

The Node API sends text here and stores the vectors in MongoDB Atlas, where Atlas Vector Search
finds the closest products, requests and help articles. Without this service REQORA falls back
to keyword search, so it is optional.
"""
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from sentence_transformers import SentenceTransformer

MODEL_NAME = os.getenv("EMBED_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
TOKEN = os.getenv("AI_SERVICE_TOKEN", "")
MAX_CHARS = 2000

_model = None


def model() -> SentenceTransformer:
    global _model
    if _model is None:
        _model = SentenceTransformer(MODEL_NAME, device="cpu")
    return _model


@asynccontextmanager
async def lifespan(_app: FastAPI):
    model()  # load once at start-up so the first request is fast
    yield


app = FastAPI(title="REQORA AI service", version="1.0.0", lifespan=lifespan)


def check_token(authorization: str | None) -> None:
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(status_code=401, detail="Invalid or missing token")


class EmbedIn(BaseModel):
    texts: list[str] = Field(..., min_length=1, max_length=64)


class SimilarityIn(BaseModel):
    query: str = Field(..., min_length=1)
    candidates: list[str] = Field(..., min_length=1, max_length=200)


def encode(texts: list[str]):
    # Normalised vectors: cosine similarity is then a plain dot product.
    return model().encode([t[:MAX_CHARS] for t in texts], normalize_embeddings=True, batch_size=32)


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_NAME, "dimensions": model().get_sentence_embedding_dimension()}


@app.post("/embed")
def embed(body: EmbedIn, authorization: str | None = Header(default=None)):
    check_token(authorization)
    vectors = encode(body.texts)
    return {"model": MODEL_NAME, "dimensions": int(vectors.shape[1]), "vectors": vectors.tolist()}


@app.post("/similarity")
def similarity(body: SimilarityIn, authorization: str | None = Header(default=None)):
    """Scores each candidate against the query (cosine, -1..1). Handy for small re-ranking jobs."""
    check_token(authorization)
    vectors = encode([body.query, *body.candidates])
    scores = (vectors[1:] @ vectors[0]).tolist()
    return {"scores": [round(float(s), 4) for s in scores]}
