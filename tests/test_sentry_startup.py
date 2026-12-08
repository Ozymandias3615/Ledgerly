import os
import subprocess
import sys

from .conftest import BACKEND_DIR


def test_server_imports_with_sentry_enabled():
    """Sentry is only initialised on Render, so the rest of the suite never
    exercises it. An incompatible sentry-sdk once crashed production startup
    while every other test passed. Runs in a subprocess because server.py reads
    these variables at import time; the DSN is fake and no event is sent."""
    env = {
        **os.environ,
        "RENDER": "true",
        "SENTRY_DSN": "https://public@sentry.invalid/1",
        "MONGO_URL": "mongodb://localhost:27017",
    }
    result = subprocess.run(
        [sys.executable, "-c", "import server; assert server.SENTRY_ENABLED"],
        cwd=BACKEND_DIR, env=env, capture_output=True, text=True, timeout=120,
    )
    assert result.returncode == 0, result.stderr
