from pathlib import Path
from typing import Union
from uuid import UUID
from app.core.config import settings


def _safe_resolve(subdir: str, filename: str) -> Path:
    base = (settings.storage_root / subdir).resolve()
    target = (base / filename).resolve()
    if not str(target).startswith(str(base)):
        raise ValueError("Invalid storage path detected.")
    return target


def dataset_file_path(user_id: Union[str, UUID], dataset_id: Union[str, UUID]) -> Path:
    return _safe_resolve("datasets", f"{user_id}_{dataset_id}.csv")


def synthetic_file_path(user_id: Union[str, UUID], job_id: Union[str, UUID]) -> Path:
    return _safe_resolve("synthetic", f"{user_id}_{job_id}.csv")


def model_file_path(user_id: Union[str, UUID], job_id: Union[str, UUID]) -> Path:
    return _safe_resolve("models", f"{user_id}_{job_id}.joblib")


def remove_file_safely(path_str: Union[str, Path, None]) -> None:
    if not path_str:
        return
    try:
        p = Path(path_str).resolve()
        root = settings.storage_root.resolve()
        if str(p).startswith(str(root)) and p.is_file():
            p.unlink()
    except OSError:
        pass
