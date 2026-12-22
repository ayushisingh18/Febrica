from typing import Any
import numpy as np
import pandas as pd
from app.utils.csv_utils import classify_columns, to_json_safe


def _compute_histogram(series: pd.Series, bins: int = 16) -> list[dict[str, Any]]:
    clean = pd.to_numeric(series, errors="coerce").dropna()
    if len(clean) == 0:
        return []
    if clean.nunique() <= 1:
        val = float(clean.iloc[0])
        return [{"bin": f"{val:.2g}", "start": val, "end": val, "count": int(len(clean))}]
    counts, edges = np.histogram(clean.to_numpy(dtype=float), bins=min(bins, max(4, clean.nunique())))
    result = []
    for i in range(len(counts)):
        lo, hi = float(edges[i]), float(edges[i + 1])
        label = f"{lo:.2f}–{hi:.2f}" if abs(hi - lo) < 100 else f"{lo:,.0f}–{hi:,.0f}"
        result.append({"bin": label, "start": round(lo, 4), "end": round(hi, 4), "count": int(counts[i])})
    return result


def profile_dataframe(df: pd.DataFrame) -> dict[str, Any]:
    numerical_cols, categorical_cols, dtypes_map = classify_columns(df)
    total_rows = int(len(df))
    total_cols = int(len(df.columns))
    missing_total = int(df.isna().sum().sum())
    total_cells = max(total_rows * total_cols, 1)
    duplicate_rows = int(df.duplicated().sum())
    memory_bytes = int(df.memory_usage(deep=True).sum())

    column_overview: list[dict[str, Any]] = []
    for col in df.columns:
        s = df[col]
        miss = int(s.isna().sum())
        uniq = int(s.nunique(dropna=True))
        column_overview.append(
            {
                "name": col,
                "dtype": dtypes_map.get(col, "categorical"),
                "kind": "numerical" if col in numerical_cols else "categorical",
                "missing_count": miss,
                "missing_pct": round((miss / max(total_rows, 1)) * 100, 2),
                "unique_count": uniq,
                "unique_pct": round((uniq / max(total_rows, 1)) * 100, 2),
            }
        )

    numerical_analysis: list[dict[str, Any]] = []
    outlier_summary: list[dict[str, Any]] = []
    for col in numerical_cols:
        s = pd.to_numeric(df[col], errors="coerce").dropna()
        if len(s) == 0:
            continue
        q1 = float(s.quantile(0.25))
        q3 = float(s.quantile(0.75))
        iqr = q3 - q1
        lower = q1 - 1.5 * iqr
        upper = q3 + 1.5 * iqr
        outliers = int(((s < lower) | (s > upper)).sum()) if iqr > 0 else 0
        skew_val = float(s.skew()) if len(s) > 2 else 0.0

        numerical_analysis.append(
            to_json_safe(
                {
                    "column": col,
                    "count": int(len(s)),
                    "missing": int(df[col].isna().sum()),
                    "mean": round(float(s.mean()), 4),
                    "median": round(float(s.median()), 4),
                    "std": round(float(s.std(ddof=1)) if len(s) > 1 else 0.0, 4),
                    "min": round(float(s.min()), 4),
                    "q25": round(q1, 4),
                    "q75": round(q3, 4),
                    "max": round(float(s.max()), 4),
                    "skewness": round(skew_val, 4),
                    "outlier_count": outliers,
                    "outlier_pct": round((outliers / max(len(s), 1)) * 100, 2),
                    "histogram": _compute_histogram(s, bins=16),
                }
            )
        )
        outlier_summary.append(
            {
                "column": col,
                "outlier_count": outliers,
                "outlier_pct": round((outliers / max(len(s), 1)) * 100, 2),
                "lower_fence": to_json_safe(round(lower, 4)),
                "upper_fence": to_json_safe(round(upper, 4)),
            }
        )

    categorical_analysis: list[dict[str, Any]] = []
    for col in categorical_cols:
        s = df[col].dropna().astype(str)
        vc = s.value_counts()
        total_non_null = max(int(len(s)), 1)
        rare_threshold = max(1, int(total_non_null * 0.02))
        rare_categories = [str(k) for k, v in vc.items() if int(v) <= rare_threshold]
        top_values = [
            {
                "value": str(k),
                "count": int(v),
                "pct": round((int(v) / total_non_null) * 100, 2),
            }
            for k, v in vc.head(12).items()
        ]
        categorical_analysis.append(
            {
                "column": col,
                "unique_count": int(vc.size),
                "missing": int(df[col].isna().sum()),
                "most_common": str(vc.index[0]) if len(vc) > 0 else None,
                "most_common_pct": round((int(vc.iloc[0]) / total_non_null) * 100, 2) if len(vc) > 0 else 0.0,
                "rare_count": len(rare_categories),
                "rare_categories": rare_categories[:10],
                "frequencies": top_values,
            }
        )

    # Correlation matrix (cap at 18 numerical columns for readable heatmaps)
    corr_cols = numerical_cols[:18]
    correlation_matrix: dict[str, Any] = {"columns": corr_cols, "matrix": [], "top_pairs": []}
    if len(corr_cols) >= 2:
        num_df = df[corr_cols].apply(pd.to_numeric, errors="coerce")
        corr = num_df.corr().fillna(0.0)
        matrix_rows = []
        pairs = []
        for i, c1 in enumerate(corr_cols):
            row_vals = []
            for j, c2 in enumerate(corr_cols):
                val = round(float(corr.iloc[i, j]), 4)
                row_vals.append(val)
                if j > i:
                    pairs.append({"feature_a": c1, "feature_b": c2, "correlation": val, "abs_corr": abs(val)})
            matrix_rows.append(row_vals)
        pairs.sort(key=lambda x: x["abs_corr"], reverse=True)
        correlation_matrix = {
            "columns": corr_cols,
            "matrix": matrix_rows,
            "top_pairs": [{"feature_a": p["feature_a"], "feature_b": p["feature_b"], "correlation": p["correlation"]} for p in pairs[:10]],
        }

    # Class imbalance detection for plausible classification target columns (2–10 unique values)
    class_imbalance: list[dict[str, Any]] = []
    for col in df.columns:
        s = df[col].dropna()
        nunique = int(s.nunique())
        if 2 <= nunique <= 10:
            vc = s.astype(str).value_counts()
            max_cnt = int(vc.iloc[0])
            min_cnt = int(vc.iloc[-1])
            ratio = round(max_cnt / max(min_cnt, 1), 2)
            class_imbalance.append(
                {
                    "column": col,
                    "num_classes": nunique,
                    "majority_class": str(vc.index[0]),
                    "minority_class": str(vc.index[-1]),
                    "majority_count": max_cnt,
                    "minority_count": min_cnt,
                    "imbalance_ratio": ratio,
                    "is_imbalanced": ratio >= 1.8,
                    "distribution": [
                        {"label": str(k), "count": int(v), "pct": round((int(v) / max(len(s), 1)) * 100, 2)}
                        for k, v in vc.items()
                    ],
                }
            )
    class_imbalance.sort(key=lambda x: x["imbalance_ratio"], reverse=True)

    return to_json_safe(
        {
            "general": {
                "total_rows": total_rows,
                "total_columns": total_cols,
                "missing_values": missing_total,
                "missing_pct": round((missing_total / total_cells) * 100, 2),
                "duplicate_rows": duplicate_rows,
                "duplicate_pct": round((duplicate_rows / max(total_rows, 1)) * 100, 2),
                "memory_bytes": memory_bytes,
                "numerical_count": len(numerical_cols),
                "categorical_count": len(categorical_cols),
                "total_unique_values": int(sum(df[c].nunique(dropna=True) for c in df.columns)),
            },
            "columns": column_overview,
            "numerical": numerical_analysis,
            "categorical": categorical_analysis,
            "correlation": correlation_matrix,
            "outliers": outlier_summary,
            "class_imbalance": class_imbalance[:8],
        }
    )
