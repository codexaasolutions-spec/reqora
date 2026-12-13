# REQORA AI service (Python, FastAPI, Sentence Transformers)

Turns text into 384-number vectors (`all-MiniLM-L6-v2`). The Node API stores them on products,
buyer requests and help articles, and MongoDB Atlas Vector Search finds the closest ones. It powers
semantic product search, "similar products you could buy instead", recommendations, price
suggestions and the assistant's help search. If this service is off, REQORA uses keyword search.

## Endpoints

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/health` | | model name and vector size |
| POST | `/embed` | `{"texts": ["..."]}` (max 64) | `{"vectors": [[...]], "dimensions": 384}` |
| POST | `/similarity` | `{"query": "...", "candidates": ["..."]}` | cosine scores |

Set `AI_SERVICE_TOKEN` to require `Authorization: Bearer <token>` on `/embed` and `/similarity`.

## Run locally

```
cd ai-service
python -m venv .venv && .venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8000
```

## Deploy on Railway

1. In the same Railway project: New -> GitHub repo -> this repo. In the service settings set
   **Root directory** to `ai-service`. Railway builds the Dockerfile (the first build takes a few minutes).
2. Variables: `AI_SERVICE_TOKEN` = any long random string.
3. Settings -> Networking: generate a domain (or use the private URL `http://<service>.railway.internal:8000`).
4. In REQORA: Admin -> Settings -> Semantic search: paste the URL and the token, press Test, turn it on,
   then press **Index everything**.

## Atlas Vector Search indexes

In Atlas: your cluster -> Atlas Search -> Create index -> **Atlas Vector Search (JSON editor)**. Create one
index named `reqora_vector` on each of the collections `products`, `buyerrequests` and `helparticles`:

```json
{ "fields": [ { "type": "vector", "path": "embedding", "numDimensions": 384, "similarity": "cosine" } ] }
```

Until the indexes exist (or on a local MongoDB), REQORA compares the vectors itself, which is fine for
a few thousand documents.
