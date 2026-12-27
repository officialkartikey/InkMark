import os
from hmac import compare_digest
from contextlib import asynccontextmanager
from threading import Lock
from fastapi import FastAPI, HTTPException, Request
from detector import Detector, MODEL
from schemas import Article

lock = Lock()


@asynccontextmanager
async def lifespan(app):
    app.state.detector = Detector()
    try:
        yield
    finally:
        del app.state.detector


app = FastAPI(lifespan=lifespan)


@app.get("/health")
def health():
    if getattr(app.state, "detector", None) is None:
        raise HTTPException(503, "Detector unavailable")
    return {"model": MODEL, "ready": True}


@app.post("/detect")
def detect(article: Article, request: Request):
    key = os.getenv("AI_SERVICE_KEY")
    if not key:
        raise HTTPException(503, "Detector unavailable")
    supplied = request.headers.get("x-api-key", "")
    if not compare_digest(supplied.encode(), key.encode()):
        raise HTTPException(401, "Unauthorized")
    health()
    if not lock.acquire(blocking=False):
        raise HTTPException(503, "Detector busy")
    try:
        return app.state.detector.analyze(article.text)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    finally:
        lock.release()
