import csv
import io
import math
from pathlib import Path
from typing import Any
import numpy as np
import pandas as pd
from app.core.config import settings


class CSVValidationError(ValueError):
    """Raised when an uploaded CSV fails validation checks."""


def sanitize_filename(filename: str) -> str:
    clean = Path(filename).name.strip()
    if not clean:
        return "dataset.csv"
    return "".join(ch if ch.isalnum() or ch in ("-", "_", ".", " ") else "_" for ch in clean)[:200]


def to_json_safe(value: Any) -> Any:
    """Recursively convert numpy/pandas/NaN/Inf values into JSON-safe Python primitives."""
    if value is None:
        return None
    if isinstance(value, (bool, np.bool_)):
        return bool(value)
    if isinstance(value, (int, np.integer)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        v = float(value)
        if math.isnan(v) or math.isinf(v):
            return None
        return v
    if isinstance(value, dict):
        return {str(k): to_json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [to_json_safe(v) for v in value]
    if pd.isna(value):
        return None
    return str(value)


def validate_and_parse_csv(raw_bytes: bytes, filename: str) -> pd.DataFrame:
    if not filename.lower().endswith(".csv"):
        raise CSVValidationError("Only .csv files are supported.")
    if not raw_bytes or len(raw_bytes.strip()) == 0:
        raise CSVValidationError("The uploaded CSV file is empty.")
    if len(raw_bytes) > settings.max_upload_bytes:
        raise CSVValidationError(
            f"File exceeds the maximum upload size of {settings.MAX_UPLOAD_MB} MB."
        )

    # Reject binary files early
    if b"\x00" in raw_bytes[:4096]:
        raise CSVValidationError("File appears to be binary rather than a valid CSV text file.")

    # Decode with UTF-8 fallback to latin-1
    text: str
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            text = raw_bytes.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise CSVValidationError("Could not decode CSV file text encoding.")

    # Detect duplicate headers BEFORE pandas auto-renames them (.1, .2)
    try:
        reader = csv.reader(io.StringIO(text))
        header = next(reader, None)
    except csv.Error as exc:
        raise CSVValidationError(f"Malformed CSV structure: {exc}") from exc

    if not header or all(h.strip() == "" for h in header):
        raise CSVValidationError("CSV file is missing a valid header row.")

    normalized_headers = [h.strip() for h in header]
    if any(h == "" for h in normalized_headers):
        raise CSVValidationError("CSV contains empty column names. Please name every column.")

    seen: set[str] = set()
    duplicates: list[str] = []
    for h in normalized_headers:
        low = h.lower()
        if low in seen:
            duplicates.append(h)
        seen.add(low)
    if duplicates:
        raise CSVValidationError(
            f"Duplicate column names detected: {', '.join(sorted(set(duplicates)))}"
        )

    if len(normalized_headers) > settings.MAX_COLUMNS:
        raise CSVValidationError(
            f"Dataset has {len(normalized_headers)} columns, exceeding the limit of {settings.MAX_COLUMNS}."
        )

    try:
        df = pd.read_csv(io.StringIO(text), low_memory=False)
    except Exception as exc:
        raise CSVValidationError(f"Failed to parse CSV file: {exc}") from exc

    # Strip whitespace around column names
    df.columns = [str(c).strip() for c in df.columns]

    if df.empty or len(df) == 0:
        raise CSVValidationError("Dataset contains headers only and no data rows.")
    if len(df) > settings.MAX_ROWS:
        raise CSVValidationError(
            f"Dataset has {len(df):,} rows, exceeding the limit of {settings.MAX_ROWS:,}."
        )

    # Check unsupported all-complex / object container columns
    for col in df.columns:
        dtype_str = str(df[col].dtype)
        if "complex" in dtype_str:
            raise CSVValidationError(f"Column '{col}' has unsupported dtype '{dtype_str}'.")

    # Drop completely empty rows? Keep raw but verify not all-NaN
    if df.isna().all().all():
        raise CSVValidationError("Dataset contains only missing values.")

    return df


def classify_columns(df: pd.DataFrame) -> tuple[list[str], list[str], dict[str, str]]:
    """Split columns into numerical and categorical lists, plus readable dtype map."""
    numerical: list[str] = []
    categorical: list[str] = []
    dtypes: dict[str, str] = {}

    for col in df.columns:
        series = df[col]
        if pd.api.types.is_bool_dtype(series):
            categorical.append(col)
            dtypes[col] = "boolean"
        elif pd.api.types.is_numeric_dtype(series):
            # Treat very low-cardinality integer columns? Keep them numerical in metadata
            # so stats/correlations work; let UI/user choose target column freely.
            numerical.append(col)
            dtypes[col] = "integer" if pd.api.types.is_integer_dtype(series) else "float"
        elif pd.api.types.is_datetime64_any_dtype(series):
            categorical.append(col)
            dtypes[col] = "datetime"
        else:
            categorical.append(col)
            dtypes[col] = "categorical"

    return numerical, categorical, dtypes


def load_csv(path: str | Path) -> pd.DataFrame:
    return pd.read_csv(path, low_memory=False)


def dataframe_preview_rows(df: pd.DataFrame, offset: int = 0, limit: int = 50) -> list[dict[str, Any]]:
    sliced = df.iloc[offset : offset + limit]
    rows: list[dict[str, Any]] = []
    for record in sliced.to_dict(orient="records"):
        rows.append({str(k): to_json_safe(v) for k, v in record.items()})
    return rows
