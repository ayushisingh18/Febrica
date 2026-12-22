from pathlib import Path
from typing import Any
import joblib


def save_model_artifact(artifact: Any, path: Path) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, path)
    return str(path)


def load_model_artifact(path: Path) -> Any:
    return joblib.load(path)
