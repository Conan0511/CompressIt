"""
One-command Modal.com deployment for CompressIt Cloud GPU Worker.

Modal Starter Plan includes $30/month in free compute credits and scales to zero when idle.

Deploy steps:
    pip install modal
    modal setup
    modal deploy worker/modal_app.py

Modal will print a permanent HTTPS URL like:
    https://<your-username>--compressit-cloud-worker-fastapi-app.modal.run
Paste that URL into CompressIt -> Cloud GPU!
"""

import modal

app = modal.App("compressit-cloud-worker")

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("fastapi>=0.115.0", "python-multipart>=0.0.12")
    .add_local_file("worker/server.py", remote_path="/root/server.py")
)


@app.function(
    image=image,
    gpu="T4",
    cpu=4.0,
    memory=8192,
    timeout=600,
    scaledown_window=60,
)
@modal.asgi_app()
def fastapi_app():
    import sys

    sys.path.insert(0, "/root")
    from server import app as compressit_app

    return compressit_app
