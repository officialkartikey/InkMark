"""Run uv run modal deploy modal_app.py from ai-detection-service."""

import modal

app = modal.App("inkmark-detector")

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("libgomp1")
    .uv_sync(frozen=True)
    .env({
        "OMP_NUM_THREADS": "2",
        "MKL_NUM_THREADS": "2",
        "PYTHONPATH": "/root"
    })
    .add_local_python_source(
        "chunking",
        "detector",
        "schemas",
        "main",
        copy=True
    )
    .run_commands(
        """python -c "import torch, main; assert torch.version.cuda is None; main.Detector()" """
    )
    .env({"HF_HUB_OFFLINE": "1"})
)


@app.function(
    image=image,
    cpu=2,
    memory=8192,
    min_containers=0,
    max_containers=1,
    scaledown_window=60,
    timeout=145,
    secrets=[modal.Secret.from_name("inkmark-ai", required_keys=["AI_SERVICE_KEY"])],
)
@modal.asgi_app()
def web():
    from main import app as api

    return api
