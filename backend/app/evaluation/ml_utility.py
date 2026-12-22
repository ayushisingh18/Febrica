from __future__ import annotations

from typing import Any, Optional
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import LabelEncoder, OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor
from app.utils.csv_utils import to_json_safe


def detect_target_column(df: pd.DataFrame) -> Optional[str]:
    """Heuristically pick a reasonable target column (prefer last low-cardinality column)."""
    candidates = [
        "churn", "target", "label", "default", "fraud", "outcome", "class", "status", "price", "value"
    ]
    lower_map = {c.lower(): c for c in df.columns}
    for cand in candidates:
        for col_low, real_name in lower_map.items():
            if cand in col_low:
                return real_name
    for col in reversed(list(df.columns)):
        if 2 <= df[col].nunique(dropna=True) <= 10:
            return col
    return df.columns[-1] if len(df.columns) > 1 else None


def _build_preprocessor(X: pd.DataFrame) -> ColumnTransformer:
    num_cols = [c for c in X.columns if pd.api.types.is_numeric_dtype(X[c]) and not pd.api.types.is_bool_dtype(X[c])]
    cat_cols = [c for c in X.columns if c not in num_cols]

    transformers = []
    if num_cols:
        transformers.append(
            (
                "num",
                Pipeline([("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]),
                num_cols,
            )
        )
    if cat_cols:
        transformers.append(
            (
                "cat",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
                    ]
                ),
                cat_cols,
            )
        )
    return ColumnTransformer(transformers=transformers, remainder="drop")


def _infer_task_type(series: pd.Series) -> str:
    clean = series.dropna()
    if pd.api.types.is_bool_dtype(clean) or not pd.api.types.is_numeric_dtype(clean):
        return "classification"
    nunique = int(clean.nunique())
    if nunique <= 12 and (nunique / max(len(clean), 1)) < 0.15:
        return "classification"
    return "regression"


def evaluate_ml_utility_tstr(
    real_df: pd.DataFrame,
    synth_df: pd.DataFrame,
    target_column: Optional[str] = None,
    test_size: float = 0.25,
    random_seed: int = 42,
) -> dict[str, Any]:
    """
    Train on Synthetic, Test on Real (TSTR) evaluation.
    Compares baseline models trained on real_train vs identical models trained on synthetic_df,
    both evaluated on the exact same untouched real_test holdout set.
    """
    common_cols = [c for c in real_df.columns if c in synth_df.columns]
    if len(common_cols) < 2:
        return {"available": False, "reason": "Need at least 2 shared columns for ML utility evaluation."}

    target = target_column if target_column in common_cols else detect_target_column(real_df[common_cols])
    if not target:
        return {"available": False, "reason": "Could not determine a target column."}

    r_work = real_df[common_cols].dropna(subset=[target]).copy()
    s_work = synth_df[common_cols].dropna(subset=[target]).copy()

    if len(r_work) < 25 or len(s_work) < 15:
        return {
            "available": False,
            "reason": "Not enough non-null target rows for a reliable train/test split.",
        }

    task_type = _infer_task_type(r_work[target])
    feature_cols = [c for c in common_cols if c != target]

    # Normalize object columns to string for consistent encoding
    for c in feature_cols:
        if r_work[c].dtype == "object" or s_work[c].dtype == "object":
            r_work[c] = r_work[c].astype(str)
            s_work[c] = s_work[c].astype(str)

    X_real = r_work[feature_cols]
    X_synth = s_work[feature_cols]

    model_results: list[dict[str, Any]] = []
    utility_ratios: list[float] = []

    if task_type == "classification":
        le = LabelEncoder()
        y_real = le.fit_transform(r_work[target].astype(str))
        # Keep synthetic rows whose class exists in real target vocabulary
        valid_mask = s_work[target].astype(str).isin(set(le.classes_))
        if valid_mask.sum() < 10:
            return {
                "available": False,
                "reason": "Synthetic target values do not match classes in the real dataset.",
            }
        X_synth = X_synth.loc[valid_mask]
        y_synth = le.transform(s_work.loc[valid_mask, target].astype(str))

        if len(np.unique(y_real)) < 2:
            return {"available": False, "reason": "Real target column has fewer than 2 classes."}

        try:
            X_train_r, X_test_r, y_train_r, y_test_r = train_test_split(
                X_real, y_real, test_size=test_size, random_state=random_seed, stratify=y_real
            )
        except ValueError:
            X_train_r, X_test_r, y_train_r, y_test_r = train_test_split(
                X_real, y_real, test_size=test_size, random_state=random_seed
            )

        if len(np.unique(y_synth)) < 2:
            return {
                "available": False,
                "reason": (
                    "Synthetic data contains only 1 target class (common for SMOTE minority-only output). "
                    "Select a full-dataset generator (Gaussian Copula, CTGAN, TVAE) or use SMOTE balanced mode."
                ),
            }

        models = {
            "Logistic Regression": LogisticRegression(max_iter=600, random_state=random_seed),
            "Decision Tree": DecisionTreeClassifier(max_depth=8, random_state=random_seed),
            "Random Forest": RandomForestClassifier(n_estimators=80, max_depth=12, random_state=random_seed, n_jobs=-1),
        }
        is_binary = len(le.classes_) == 2

        for name, estimator in models.items():
            row_metrics: dict[str, Any] = {"model": name, "real": {}, "synthetic": {}}
            for label, (Xt, yt) in (("real", (X_train_r, y_train_r)), ("synthetic", (X_synth, y_synth))):
                pre = _build_preprocessor(Xt)
                # Clone fresh estimator
                est_cls = type(estimator)
                pipe = Pipeline([("pre", pre), ("clf", est_cls(**estimator.get_params()))])
                pipe.fit(Xt, yt)
                preds = pipe.predict(X_test_r)
                acc = float(accuracy_score(y_test_r, preds))
                prec = float(precision_score(y_test_r, preds, average="weighted", zero_division=0))
                rec = float(recall_score(y_test_r, preds, average="weighted", zero_division=0))
                f1 = float(f1_score(y_test_r, preds, average="weighted", zero_division=0))
                roc_auc = None
                try:
                    if hasattr(pipe, "predict_proba"):
                        probs = pipe.predict_proba(X_test_r)
                        if is_binary and probs.shape[1] == 2:
                            roc_auc = float(roc_auc_score(y_test_r, probs[:, 1]))
                        elif not is_binary and len(np.unique(y_test_r)) == probs.shape[1]:
                            roc_auc = float(roc_auc_score(y_test_r, probs, multi_class="ovr", average="weighted"))
                except Exception:
                    roc_auc = None

                row_metrics[label] = {
                    "accuracy": round(acc, 4),
                    "precision": round(prec, 4),
                    "recall": round(rec, 4),
                    "f1_score": round(f1, 4),
                    "roc_auc": round(roc_auc, 4) if roc_auc is not None else None,
                }

            real_f1 = max(row_metrics["real"]["f1_score"], 1e-6)
            retention = float(np.clip((row_metrics["synthetic"]["f1_score"] / real_f1) * 100.0, 0.0, 100.0))
            row_metrics["utility_retention_pct"] = round(retention, 2)
            model_results.append(row_metrics)
            utility_ratios.append(retention)

    else:
        y_real = pd.to_numeric(r_work[target], errors="coerce")
        y_synth = pd.to_numeric(s_work[target], errors="coerce")
        r_mask = y_real.notna()
        s_mask = y_synth.notna()
        X_real, y_real = X_real.loc[r_mask], y_real.loc[r_mask].to_numpy(dtype=float)
        X_synth, y_synth = X_synth.loc[s_mask], y_synth.loc[s_mask].to_numpy(dtype=float)

        X_train_r, X_test_r, y_train_r, y_test_r = train_test_split(
            X_real, y_real, test_size=test_size, random_state=random_seed
        )

        models = {
            "Linear Regression": LinearRegression(),
            "Decision Tree": DecisionTreeRegressor(max_depth=8, random_state=random_seed),
            "Random Forest": RandomForestRegressor(n_estimators=80, max_depth=12, random_state=random_seed, n_jobs=-1),
        }

        for name, estimator in models.items():
            row_metrics = {"model": name, "real": {}, "synthetic": {}}
            for label, (Xt, yt) in (("real", (X_train_r, y_train_r)), ("synthetic", (X_synth, y_synth))):
                pre = _build_preprocessor(Xt)
                est_cls = type(estimator)
                pipe = Pipeline([("pre", pre), ("reg", est_cls(**estimator.get_params()))])
                pipe.fit(Xt, yt)
                preds = pipe.predict(X_test_r)
                mae = float(mean_absolute_error(y_test_r, preds))
                mse = float(mean_squared_error(y_test_r, preds))
                rmse = float(np.sqrt(mse))
                r2 = float(r2_score(y_test_r, preds))
                row_metrics[label] = {
                    "mae": round(mae, 4),
                    "mse": round(mse, 4),
                    "rmse": round(rmse, 4),
                    "r2": round(r2, 4),
                }

            real_rmse = max(row_metrics["real"]["rmse"], 1e-6)
            synth_rmse = max(row_metrics["synthetic"]["rmse"], 1e-6)
            # Utility retention based on RMSE ratio (capped 0..100)
            retention = float(np.clip((real_rmse / synth_rmse) * 100.0, 0.0, 100.0))
            row_metrics["utility_retention_pct"] = round(retention, 2)
            model_results.append(row_metrics)
            utility_ratios.append(retention)

    overall_ml_score = round(float(np.mean(utility_ratios)), 2) if utility_ratios else 0.0

    return to_json_safe(
        {
            "available": True,
            "task_type": task_type,
            "target_column": target,
            "test_size": test_size,
            "real_train_rows": int(len(X_train_r)),
            "real_test_rows": int(len(X_test_r)),
            "synthetic_train_rows": int(len(X_synth)),
            "overall_utility_score": overall_ml_score,
            "models": model_results,
            "methodology": (
                "Models are trained independently on the real training split (baseline) and on the "
                "synthetic dataset (TSTR), then evaluated on the exact same untouched real holdout test set."
            ),
        }
    )
