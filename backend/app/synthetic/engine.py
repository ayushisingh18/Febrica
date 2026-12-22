from __future__ import annotations

import random
import time
import warnings
from dataclasses import dataclass
from typing import Any, Callable, Optional

import numpy as np
import pandas as pd
from sklearn.preprocessing import OrdinalEncoder

ProgressCallback = Optional[Callable[[int, str], None]]


@dataclass
class SynthesisOutput:
    synthetic_df: pd.DataFrame
    training_time_sec: float
    generation_time_sec: float
    model_artifact: Any
    notes: dict[str, Any]


def _set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    try:
        import torch

        torch.manual_seed(seed)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(seed)
    except Exception:
        pass


def preprocess_missing_values(df: pd.DataFrame, strategy: str) -> pd.DataFrame:
    """Handle missing values cleanly before model fitting."""
    work = df.copy()
    if strategy == "drop":
        work = work.dropna().reset_index(drop=True)
        if len(work) < 10:
            raise ValueError(
                "Dropping rows with missing values left fewer than 10 rows. "
                "Try using the 'impute' strategy instead."
            )
        return work

    if strategy == "impute":
        for col in work.columns:
            if work[col].isna().any():
                if pd.api.types.is_bool_dtype(work[col]):
                    mode = work[col].mode(dropna=True)
                    work[col] = work[col].fillna(mode.iloc[0] if len(mode) > 0 else False)
                elif pd.api.types.is_numeric_dtype(work[col]):
                    median_val = work[col].median()
                    work[col] = work[col].fillna(0.0 if pd.isna(median_val) else median_val)
                else:
                    mode = work[col].mode(dropna=True)
                    fill_val = str(mode.iloc[0]) if len(mode) > 0 else "Unknown"
                    work[col] = work[col].fillna(fill_val)
        return work

    # 'keep' lets SDV transformers handle missing values directly
    return work


def _build_sdv_metadata(df: pd.DataFrame):
    """Compatible with both SDV 2.x (Metadata) and SDV 1.x (SingleTableMetadata)."""
    try:
        from sdv.metadata import Metadata

        metadata = Metadata.detect_from_dataframe(data=df, table_name="data")
        return metadata, "v2"
    except (ImportError, AttributeError, TypeError):
        from sdv.metadata import SingleTableMetadata

        metadata = SingleTableMetadata()
        metadata.detect_from_dataframe(df)
        return metadata, "v1"


def _run_smote(
    df: pd.DataFrame,
    target_column: Optional[str],
    num_rows: int,
    random_seed: int,
    parameters: dict[str, Any],
    on_progress: ProgressCallback,
) -> SynthesisOutput:
    """SMOTE minority-class oversampling (NOT a general-purpose full-dataset generator)."""
    from imblearn.over_sampling import SMOTE, SMOTENC

    if not target_column or target_column not in df.columns:
        raise ValueError(
            "SMOTE requires selecting a categorical/binary classification target column."
        )

    work = preprocess_missing_values(df, "impute")
    y = work[target_column]
    nunique = int(y.nunique(dropna=True))
    if nunique < 2 or nunique > 20:
        raise ValueError(
            f"SMOTE is only valid for classification targets (2–20 classes). "
            f"Column '{target_column}' has {nunique} unique values."
        )

    class_counts = y.value_counts()
    minority_count = int(class_counts.min())
    majority_count = int(class_counts.max())
    if minority_count < 2:
        raise ValueError(
            f"The smallest class in '{target_column}' has only {minority_count} sample(s). "
            "SMOTE needs at least 2 samples in the minority class."
        )
    if minority_count == majority_count:
        raise ValueError(
            f"Target column '{target_column}' is already perfectly balanced "
            f"({majority_count} per class). SMOTE is designed for imbalanced datasets."
        )

    if on_progress:
        on_progress(35, "Preparing features for SMOTE minority-class oversampling")

    X = work.drop(columns=[target_column]).copy()
    cat_cols = [
        c for c in X.columns if not pd.api.types.is_numeric_dtype(X[c]) or pd.api.types.is_bool_dtype(X[c])
    ]
    num_cols = [c for c in X.columns if c not in cat_cols]

    k_requested = int(parameters.get("k_neighbors", 5))
    k_neighbors = max(1, min(k_requested, minority_count - 1))

    t0 = time.perf_counter()
    if on_progress:
        on_progress(60, f"Running {'SMOTENC' if cat_cols else 'SMOTE'} (k_neighbors={k_neighbors})")

    if cat_cols:
        # Ensure categorical columns are string dtype and use SMOTENC
        for c in cat_cols:
            X[c] = X[c].astype(str)
        cat_indices = [X.columns.get_loc(c) for c in cat_cols]
        if num_cols:
            sampler = SMOTENC(
                categorical_features=cat_indices,
                random_state=random_seed,
                k_neighbors=k_neighbors,
            )
            X_res, y_res = sampler.fit_resample(X, y)
            X_res_df = pd.DataFrame(X_res, columns=X.columns)
        else:
            # All-categorical fallback via ordinal encoding + SMOTE
            encoder = OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)
            X_enc = encoder.fit_transform(X)
            sampler = SMOTE(random_state=random_seed, k_neighbors=k_neighbors)
            X_res_enc, y_res = sampler.fit_resample(X_enc, y)
            X_res_enc = np.round(X_res_enc)
            for idx, cats in enumerate(encoder.categories_):
                X_res_enc[:, idx] = np.clip(X_res_enc[:, idx], 0, len(cats) - 1)
            X_res_df = pd.DataFrame(encoder.inverse_transform(X_res_enc), columns=X.columns)
    else:
        sampler = SMOTE(random_state=random_seed, k_neighbors=k_neighbors)
        X_res, y_res = sampler.fit_resample(X, y)
        X_res_df = pd.DataFrame(X_res, columns=X.columns)

    train_time = time.perf_counter() - t0
    t1 = time.perf_counter()

    # Preserve original numeric column dtypes where possible (e.g., ints)
    for col in num_cols:
        if pd.api.types.is_integer_dtype(work[col]):
            X_res_df[col] = np.round(pd.to_numeric(X_res_df[col], errors="coerce")).astype("Int64")

    full_resampled = X_res_df.copy()
    full_resampled[target_column] = pd.Series(y_res).values
    full_resampled = full_resampled[work.columns]

    # Separate newly synthesized minority records
    new_synthetic_only = full_resampled.iloc[len(work) :].reset_index(drop=True)
    mode = str(parameters.get("smote_output_mode", "synthetic_only"))
    if mode == "balanced_dataset":
        out_df = full_resampled
    else:
        # Return newly generated minority-class rows, capped/sampled if requested
        if len(new_synthetic_only) > num_rows:
            out_df = new_synthetic_only.sample(n=num_rows, random_state=random_seed).reset_index(drop=True)
        else:
            out_df = new_synthetic_only

    gen_time = time.perf_counter() - t1

    if on_progress:
        on_progress(90, f"Generated {len(out_df):,} SMOTE minority-class records")

    return SynthesisOutput(
        synthetic_df=out_df,
        training_time_sec=round(train_time, 3),
        generation_time_sec=round(gen_time, 3),
        model_artifact={
            "algorithm": "smote",
            "target_column": target_column,
            "k_neighbors": k_neighbors,
            "original_class_counts": {str(k): int(v) for k, v in class_counts.items()},
            "resampled_class_counts": {str(k): int(v) for k, v in pd.Series(y_res).value_counts().items()},
        },
        notes={
            "mode": mode,
            "used_smotenc": bool(cat_cols and num_cols),
            "k_neighbors": k_neighbors,
            "synthetic_minority_count": int(len(new_synthetic_only)),
            "disclaimer": (
                "SMOTE generates synthetic minority-class samples via feature-space interpolation "
                "for imbalanced classification tasks. It is NOT a general-purpose full-dataset generator."
            ),
        },
    )


def generate_synthetic_data(
    df: pd.DataFrame,
    algorithm: str,
    num_rows: int,
    random_seed: int = 42,
    selected_columns: Optional[list[str]] = None,
    missing_value_strategy: str = "impute",
    target_column: Optional[str] = None,
    parameters: Optional[dict[str, Any]] = None,
    on_progress: ProgressCallback = None,
) -> SynthesisOutput:
    params = parameters or {}
    _set_seed(random_seed)

    # Filter columns safely
    if selected_columns:
        valid_cols = [c for c in selected_columns if c in df.columns]
        if target_column and target_column in df.columns and target_column not in valid_cols:
            valid_cols.append(target_column)
        if len(valid_cols) < 2:
            raise ValueError("Please select at least 2 valid columns for synthesis.")
        work_df = df[valid_cols].copy()
    else:
        work_df = df.copy()

    if len(work_df) < 10:
        raise ValueError("Dataset must have at least 10 rows to train a synthetic data generator.")

    if algorithm == "smote":
        return _run_smote(work_df, target_column, num_rows, random_seed, params, on_progress)

    if on_progress:
        on_progress(15, "Preprocessing dataset and detecting column metadata")

    # Handle missing values
    strategy = missing_value_strategy
    if algorithm in ("ctgan", "tvae") and strategy == "keep":
        # Neural synthesizers perform far more reliably without raw NaNs in categoricals
        strategy = "impute"
    clean_df = preprocess_missing_values(work_df, strategy)

    # Ensure object columns are clean strings (no mixed types that break SDV/RDT)
    for col in clean_df.columns:
        if clean_df[col].dtype == "object":
            clean_df[col] = clean_df[col].where(clean_df[col].isna(), clean_df[col].astype(str))

    metadata, _ = _build_sdv_metadata(clean_df)

    from sdv.single_table import (
        CTGANSynthesizer,
        GaussianCopulaSynthesizer,
        TVAESynthesizer,
    )

    if on_progress:
        on_progress(30, f"Initializing {algorithm.replace('_', ' ').title()} synthesizer")

    t_train_start = time.perf_counter()

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")

        if algorithm == "gaussian_copula":
            default_dist = str(params.get("default_distribution", "beta"))
            if default_dist not in ("norm", "beta", "truncnorm", "uniform", "gamma", "gaussian_kde"):
                default_dist = "beta"
            synthesizer = GaussianCopulaSynthesizer(
                metadata=metadata,
                enforce_min_max_values=bool(params.get("enforce_min_max_values", True)),
                enforce_rounding=bool(params.get("enforce_rounding", True)),
                default_distribution=default_dist,
            )
            if on_progress:
                on_progress(45, "Fitting Gaussian Copula distributions and correlations")
            synthesizer.fit(clean_df)

        elif algorithm == "ctgan":
            epochs = max(5, min(int(params.get("epochs", 50)), 500))
            batch_size = max(20, int(params.get("batch_size", min(200, max(20, (len(clean_df) // 10) * 10)))))
            if batch_size % 10 != 0:
                batch_size = max(20, (batch_size // 10) * 10)
            synthesizer = CTGANSynthesizer(
                metadata=metadata,
                epochs=epochs,
                batch_size=batch_size,
                enforce_min_max_values=bool(params.get("enforce_min_max_values", True)),
                enforce_rounding=bool(params.get("enforce_rounding", True)),
                verbose=False,
            )
            if on_progress:
                on_progress(45, f"Training CTGAN ({epochs} epochs, batch size {batch_size})")
            synthesizer.fit(clean_df)

        elif algorithm == "tvae":
            epochs = max(5, min(int(params.get("epochs", 60)), 500))
            batch_size = max(20, int(params.get("batch_size", min(200, max(20, (len(clean_df) // 10) * 10)))))
            if batch_size % 10 != 0:
                batch_size = max(20, (batch_size // 10) * 10)
            synthesizer = TVAESynthesizer(
                metadata=metadata,
                epochs=epochs,
                batch_size=batch_size,
                enforce_min_max_values=bool(params.get("enforce_min_max_values", True)),
                enforce_rounding=bool(params.get("enforce_rounding", True)),
            )
            if on_progress:
                on_progress(45, f"Training TVAE ({epochs} epochs, batch size {batch_size})")
            synthesizer.fit(clean_df)

        else:
            raise ValueError(f"Unsupported algorithm: {algorithm}")

        training_time = time.perf_counter() - t_train_start

        if on_progress:
            on_progress(75, f"Sampling {num_rows:,} synthetic records")

        t_gen_start = time.perf_counter()
        _set_seed(random_seed + 1)
        synthetic_df = synthesizer.sample(num_rows=num_rows)
        generation_time = time.perf_counter() - t_gen_start

    # Align column order cleanly
    synthetic_df = synthetic_df[[c for c in clean_df.columns if c in synthetic_df.columns]]

    if on_progress:
        on_progress(90, "Finalizing generated synthetic dataset")

    return SynthesisOutput(
        synthetic_df=synthetic_df,
        training_time_sec=round(training_time, 3),
        generation_time_sec=round(generation_time, 3),
        model_artifact=synthesizer,
        notes={
            "missing_strategy_applied": strategy,
            "columns_synthesized": list(synthetic_df.columns),
            "sdv_epochs": params.get("epochs") if algorithm in ("ctgan", "tvae") else None,
        },
    )
