from contextlib import asynccontextmanager
from threading import Lock
from fastapi import FastAPI, HTTPException
from detector import Detector, MODEL
from schemas import Article

lock = Lock()


@asynccontextmanager
async def lifespan(app):
    app.state.detector = Detector()
    yield


app = FastAPI(lifespan=lifespan)


@app.get("/health")
def health():
    return {"model": MODEL, "ready": True}


@app.post("/detect")
def detect(article: Article):
    if not lock.acquire(blocking=False):
        raise HTTPException(503, "Detector busy")
    try:
        return app.state.detector.analyze(article.text)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    finally:
        lock.release()
