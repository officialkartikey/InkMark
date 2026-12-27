"""Run against an already started service. These are smoke samples, not a benchmark."""
import os
import httpx
from dotenv import load_dotenv

load_dotenv()

samples = {
    "human / Austen, Pride and Prejudice": (
        "It is a truth universally acknowledged, that a single man in possession "
        "of a good fortune, must be in want of a wife."
    ),
    "human / Melville, Moby-Dick": (
        "Call me Ishmael. Some years ago—never mind how long precisely—having "
        "little or no money in my purse, and nothing particular to interest me "
        "on shore, I thought I would sail about a little and see the watery part of the world."
    ),
    "AI / generated for Inkmark": (
        "Building a sustainable writing habit begins with setting realistic goals. "
        "By dedicating a few minutes each morning to reflection, writers can "
        "develop a consistent routine that fosters both creativity and discipline."
    ),
    "AI / multi-window stress case": (
        "Urban gardens transform unused spaces into thriving community hubs. "
        "They promote biodiversity while providing residents with fresh produce. "
    ) * 44,
}
for label, text in samples.items():
    result = httpx.post(os.getenv("AI_SERVICE_URL", "http://localhost:8000") + "/detect",
                        headers={"x-api-key": os.environ["AI_SERVICE_KEY"]},
                        json={"text": text}, timeout=145).raise_for_status().json()
    print(label, result["aiScore"], result["totalChunks"], flush=True)
    assert abs(result["aiScore"] + result["humanScore"] - 100) < 0.001
    assert len(result["chunks"]) == result["totalChunks"]
assert result["totalChunks"] > 1
