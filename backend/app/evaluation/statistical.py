from __future__ import annotations

from typing import Any
import numpy as np
import pandas as pd
from scipy.spatial.distance import jensenshannon
from scipy.stats import ks_2samp
from app.utils.csv_utils import to_json_safe


def _js_divergence_numeric(real_vals: np.ndarray, synth_vals: np.ndarray, bins: int = 20) -> float:
    lo = float(min(np.min(real_vals), np.min(synth_vals)))
    hi = float(max(np.max(real_vals), np.max(synth_vals)))
    if lo == hi:
        return 0.0
    edges = np.linspace(lo, hi, bins + 1)
    p, _ = np.histogram(real_vals, bins=edges)
    q, _ = np.histogram(synth_vals, bins=edges)
    p = p.astype(float) + 1e-12
    q = q.astype(float) + 1e-12
    p /= p.sum()
    q /= q.sum()
    dist = float(jensenshannon(p, q, base=2))
    return float(np.clip(dist ** 2, 0.0, 1.0)) if not np.isnan(dist) else 0.0


def evaluate_statistical_similarity(real_df: pd.DataFrame, synth_df: pd.DataFrame) -> dict[str, Any]:
    common_cols = [c for c in real_df.columns if c in synth_df.columns]
    if not common_cols:
        raise ValueError("Real and synthetic datasets share no common columns.")

    numerical_metrics: list[dict[str, Any]] = []
    categorical_metrics: list[dict[str, Any]] = []
    column_scores: list[float] = []
    distribution_comparisons: list[dict[str, Any]] = []

    num_cols: list[str] = []
    for col in common_cols:
        r_s = real_df[col]
        s_s = synth_df[col]
        is_num = pd.api.types.is_numeric_dtype(r_s) and not pd.api.types.is_bool_dtype(r_s)

        if is_num:
            r_clean = pd.to_numeric(r_s, errors="coerce").dropna().to_numpy(dtype=float)
            s_clean = pd.to_numeric(s_s, errors="coerce").dropna().to_numpy(dtype=float)
            if len(r_clean) < 2 or len(s_clean) < 2:
                continue
            num_cols.append(col)

            ks_res = ks_2samp(r_clean, s_clean)
            ks_stat = float(ks_res.statistic)
            ks_pval = float(ks_res.pvalue)
            js_div = _js_divergence_numeric(r_clean, s_clean, bins=20)
            sim_score = float(np.clip((1.0 - ks_stat) * 100.0, 0.0, 100.0))

            r_mean, s_mean = float(np.mean(r_clean)), float(np.mean(s_clean))
            r_std, s_std = float(np.std(r_clean, ddof=1)), float(np.std(s_clean, ddof=1))
            mean_diff = abs(s_mean - r_mean)
            std_diff = abs(s_std - r_std)
            mean_rel_diff = (mean_diff / (abs(r_mean) + 1e-9)) * 100.0

            numerical_metrics.append(
                {
                    "column": col,
                    "similarity_score": round(sim_score, 2),
                    "ks_statistic": round(ks_stat, 4),
                    "ks_p_value": round(ks_pval, 4),
                    "js_divergence": round(js_div, 4),
                    "real_mean": round(r_mean, 4),
                    "synth_mean": round(s_mean, 4),
                    "mean_diff": round(mean_diff, 4),
                    "mean_rel_diff_pct": round(min(mean_rel_diff, 999.9), 2),
                    "real_std": round(r_std, 4),
                    "synth_std": round(s_std, 4),
                    "std_diff": round(std_diff, 4),
                }
            )
            column_scores.append(sim_score)

            # Histogram overlay for charts (12 bins)
            lo = float(min(np.min(r_clean), np.min(s_clean)))
            hi = float(max(np.max(r_clean), np.max(s_clean)))
            if lo < hi:
                edges = np.linspace(lo, hi, 13)
                rc, _ = np.histogram(r_clean, bins=edges)
                sc, _ = np.histogram(s_clean, bins=edges)
                rp = (rc / max(rc.sum(), 1)) * 100.0
                sp = (sc / max(sc.sum(), 1)) * 100.0
                bins_data = []
                for i in range(len(rc)):
                    lbl = f"{edges[i]:.1f}" if abs(hi - lo) < 100 else f"{edges[i]:,.0f}"
                    bins_data.append(
                        {
                            "label": lbl,
                            "real_pct": round(float(rp[i]), 2),
                            "synth_pct": round(float(sp[i]), 2),
                        }
                    )
                distribution_comparisons.append(
                    {"column": col, "kind": "numerical", "bins": bins_data}
                )
        else:
            r_clean = r_s.dropna().astype(str)
            s_clean = s_s.dropna().astype(str)
            if len(r_clean) == 0 or len(s_clean) == 0:
                continue
            r_vc = r_clean.value_counts(normalize=True)
            s_vc = s_clean.value_counts(normalize=True)
            cats = sorted(set(r_vc.index).union(set(s_vc.index)))
            p = np.array([float(r_vc.get(c, 0.0)) for c in cats], dtype=float)
            q = np.array([float(s_vc.get(c, 0.0)) for c in cats], dtype=float)

            tvd = 0.5 * float(np.sum(np.abs(p - q)))
            js_dist = float(jensenshannon(p + 1e-12, q + 1e-12, base=2))
            js_div = float(np.clip(js_dist ** 2, 0.0, 1.0)) if not np.isnan(js_dist) else 0.0
            sim_score = float(np.clip((1.0 - tvd) * 100.0, 0.0, 100.0))

            cat_compare = []
            # Show top 10 categories by real frequency
            top_cats = list(r_vc.head(10).index)
            for c in top_cats:
                cat_compare.append(
                    {
                        "label": str(c),
                        "real_pct": round(float(r_vc.get(c, 0.0)) * 100.0, 2),
                        "synth_pct": round(float(s_vc.get(c, 0.0)) * 100.0, 2),
                    }
                )

            categorical_metrics.append(
                {
                    "column": col,
                    "similarity_score": round(sim_score, 2),
                    "tvd": round(tvd, 4),
                    "js_divergence": round(js_div, 4),
                    "real_unique": int(r_clean.nunique()),
                    "synth_unique": int(s_clean.nunique()),
                    "category_coverage_pct": round(
                        (len(set(r_vc.index).intersection(set(s_vc.index))) / max(len(r_vc.index), 1)) * 100.0, 2
                    ),
                }
            )
            column_scores.append(sim_score)
            distribution_comparisons.append(
                {"column": col, "kind": "categorical", "bins": cat_compare}
            )

    # Correlation similarity (numerical pairs)
    corr_cols = num_cols[:14]
    correlation_similarity = None
    corr_comparison: dict[str, Any] = {"columns": [], "real_matrix": [], "synth_matrix": [], "diff_matrix": []}
    if len(corr_cols) >= 2:
        r_corr = real_df[corr_cols].apply(pd.to_numeric, errors="coerce").corr().fillna(0.0).to_numpy()
        s_corr = synth_df[corr_cols].apply(pd.to_numeric, errors="coerce").corr().fillna(0.0).to_numpy()
        diff = np.abs(r_corr - s_corr)
        # Upper triangle mean absolute error
        tri = np.triu_indices(len(corr_cols), k=1)
        mae_corr = float(np.mean(diff[tri]))
        # Max possible diff is 2, typical diff 0..1 -> convert cleanly to 0..100 score
        correlation_similarity = round(float(np.clip((1.0 - mae_corr / 2.0) * 100.0, 0.0, 100.0)), 2)
        corr_comparison = {
            "columns": corr_cols,
            "real_matrix": np.round(r_corr, 3).tolist(),
            "synth_matrix": np.round(s_corr, 3).tolist(),
            "diff_matrix": np.round(diff, 3).tolist(),
            "mean_abs_corr_diff": round(mae_corr, 4),
        }

    avg_col_score = float(np.mean(column_scores)) if column_scores else 0.0
    if correlation_similarity is not None:
        overall_stat_score = round(0.7 * avg_col_score + 0.3 * correlation_similarity, 2)
    else:
        overall_stat_score = round(avg_col_score, 2)

    mean_ks = (
        round(float(np.mean([m["ks_statistic"] for m in numerical_metrics])), 4)
        if numerical_metrics
        else None
    )
    all_js = [m["js_divergence"] for m in numerical_metrics] + [m["js_divergence"] for m in categorical_metrics]
    mean_js = round(float(np.mean(all_js)), 4) if all_js else None

    return to_json_safe(
        {
            "overall_score": overall_stat_score,
            "column_distribution_score": round(avg_col_score, 2),
            "correlation_similarity_score": correlation_similarity,
            "mean_ks_statistic": mean_ks,
            "mean_js_divergence": mean_js,
            "numerical_metrics": numerical_metrics,
            "categorical_metrics": categorical_metrics,
            "distribution_comparisons": distribution_comparisons[:16],
            "correlation_comparison": corr_comparison,
        }
    )
