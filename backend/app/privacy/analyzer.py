from __future__ import annotations

from typing import Any, Optional
import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.neighbors import NearestNeighbors
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.linear_model import LogisticRegression
from app.utils.csv_utils import to_json_safe


def _encode_feature_matrix(
    real_df: pd.DataFrame, synth_df: pd.DataFrame, cols: list[str]
) -> tuple[np.ndarray, np.ndarray]:
    num_cols = [
        c for c in cols if pd.api.types.is_numeric_dtype(real_df[c]) and not pd.api.types.is_bool_dtype(real_df[c])
    ]
    cat_cols = [c for c in cols if c not in num_cols]

    parts_r = []
    parts_s = []

    if num_cols:
        r_num = real_df[num_cols].apply(pd.to_numeric, errors="coerce")
        s_num = synth_df[num_cols].apply(pd.to_numeric, errors="coerce")
        medians = r_num.median().fillna(0.0)
        r_num = r_num.fillna(medians)
        s_num = s_num.fillna(medians)
        scaler = StandardScaler()
        parts_r.append(scaler.fit_transform(r_num.to_numpy(dtype=float)))
        parts_s.append(scaler.transform(s_num.to_numpy(dtype=float)))

    if cat_cols:
        r_cat = real_df[cat_cols].fillna("__MISSING__").astype(str)
        s_cat = synth_df[cat_cols].fillna("__MISSING__").astype(str)
        ohe = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
        parts_r.append(ohe.fit_transform(r_cat))
        parts_s.append(ohe.transform(s_cat))

    X_r = np.hstack(parts_r) if parts_r else np.zeros((len(real_df), 1))
    X_s = np.hstack(parts_s) if parts_s else np.zeros((len(synth_df), 1))
    return X_r, X_s


def analyze_privacy_risk(
    real_df: pd.DataFrame,
    synth_df: pd.DataFrame,
    quasi_identifiers: Optional[list[str]] = None,
    sensitive_column: Optional[str] = None,
    max_sample: int = 2500,
) -> dict[str, Any]:
    common_cols = [c for c in real_df.columns if c in synth_df.columns]
    if not common_cols:
        raise ValueError("Real and synthetic datasets share no common columns.")

    # Subsample deterministically for expensive pairwise NN calculations on very large datasets
    rng = np.random.default_rng(42)
    r_eval = real_df[common_cols].copy()
    s_eval = synth_df[common_cols].copy()
    subsampled = False
    if len(r_eval) > max_sample:
        r_eval = r_eval.iloc[rng.choice(len(r_eval), size=max_sample, replace=False)].reset_index(drop=True)
        subsampled = True
    if len(s_eval) > max_sample:
        s_eval = s_eval.iloc[rng.choice(len(s_eval), size=max_sample, replace=False)].reset_index(drop=True)
        subsampled = True

    # 1. Exact record duplication check (exact matches across all shared columns)
    def _row_keys(df: pd.DataFrame) -> pd.Series:
        norm = df.copy()
        for c in norm.columns:
            if pd.api.types.is_float_dtype(norm[c]):
                norm[c] = norm[c].round(4).astype(str)
            else:
                norm[c] = norm[c].fillna("__NA__").astype(str)
        return norm.agg("||".join, axis=1)

    real_key_set = set(_row_keys(real_df[common_cols]).tolist())
    synth_keys = _row_keys(synth_df[common_cols])
    exact_dupe_count = int(synth_keys.isin(real_key_set).sum())
    exact_dupe_rate = round((exact_dupe_count / max(len(synth_df), 1)) * 100.0, 2)

    # 2. Nearest-neighbor similarity (DCR & NNDR)
    X_r, X_s = _encode_feature_matrix(r_eval, s_eval, common_cols)
    n_neighbors = min(2, len(X_r))
    nn_model = NearestNeighbors(n_neighbors=n_neighbors, metric="euclidean", n_jobs=-1)
    nn_model.fit(X_r)
    dists_sr, _ = nn_model.kneighbors(X_s)
    dcr_sr = dists_sr[:, 0]

    # Baseline: Real-to-Real leave-one-out DCR (exclude self at index 0)
    nn_rr = NearestNeighbors(n_neighbors=min(3, len(X_r)), metric="euclidean", n_jobs=-1)
    nn_rr.fit(X_r)
    dists_rr, _ = nn_rr.kneighbors(X_r)
    dcr_rr = dists_rr[:, 1] if dists_rr.shape[1] > 1 else dists_rr[:, 0]

    median_dcr_sr = float(np.median(dcr_sr))
    median_dcr_rr = float(np.median(dcr_rr))
    dcr_p5_sr = float(np.percentile(dcr_sr, 5))
    dcr_p5_rr = float(np.percentile(dcr_rr, 5))

    # NNDR (Nearest Neighbor Distance Ratio): d1 / d2; very low values indicate potential memorization
    if n_neighbors >= 2:
        nndr_sr = dcr_sr / np.maximum(dists_sr[:, 1], 1e-9)
        low_nndr_rate = round(float(np.mean(nndr_sr < 0.5) * 100.0), 2)
        median_nndr = round(float(np.median(nndr_sr)), 4)
    else:
        low_nndr_rate = 0.0
        median_nndr = 1.0

    # Memorization indicator: synthetic records closer to a real record than the 5th percentile of real-to-real distances
    close_threshold = max(dcr_p5_rr * 0.5, 1e-6)
    near_copy_rate = round(float(np.mean(dcr_sr <= close_threshold) * 100.0), 2)

    # 3. Distance-based Membership Inference Risk (shadow distinguishability approximation)
    # Split real data into pseudo-member (first half vs synthetic NN distance) vs pseudo-non-member
    mia_auc = 0.5
    try:
        # Train a simple linear classifier to distinguish real vs synthetic distance profiles
        if len(X_r) >= 40 and len(X_s) >= 20:
            r_idx = np.arange(len(X_r))
            r_tr, r_ho = train_test_split(r_idx, test_size=0.3, random_state=42)
            # Distance to synthetic set: members of training data often look closer than holdout if overfit
            nn_s = NearestNeighbors(n_neighbors=1, metric="euclidean", n_jobs=-1)
            nn_s.fit(X_s)
            d_tr = nn_s.kneighbors(X_r[r_tr])[0].ravel()
            d_ho = nn_s.kneighbors(X_r[r_ho])[0].ravel()
            scores = np.concatenate([d_tr, d_ho])
            labels = np.concatenate([np.zeros(len(d_tr)), np.ones(len(d_ho))])
            # Positive AUC > 0.5 indicates synthetic data is systematically closer to real train than holdout
            if len(np.unique(labels)) == 2 and np.std(scores) > 0:
                clf = LogisticRegression(random_state=42)
                clf.fit(scores.reshape(-1, 1), labels)
                probs = clf.predict_proba(scores.reshape(-1, 1))[:, 1]
                mia_auc = float(roc_auc_score(labels, probs))
    except Exception:
        mia_auc = 0.5
    mia_advantage = round(max(0.0, (mia_auc - 0.5) * 2.0), 4)

    # 4. Attribute Disclosure Risk indicator (quasi-identifier match rate)
    qi_cols = [c for c in (quasi_identifiers or []) if c in common_cols]
    if not qi_cols:
        # Auto-pick up to 3 low/medium cardinality categorical or integer columns as proxy quasi-identifiers
        cat_candidates = [c for c in common_cols if 2 <= real_df[c].nunique(dropna=True) <= 25]
        qi_cols = cat_candidates[: min(3, len(cat_candidates))]
    attr_target = sensitive_column if (sensitive_column and sensitive_column in common_cols and sensitive_column not in qi_cols) else None
    if not attr_target and qi_cols:
        remaining = [c for c in common_cols if c not in qi_cols]
        attr_target = remaining[-1] if remaining else None

    qi_match_rate = 0.0
    attr_disclosure_rate = 0.0
    if qi_cols:
        r_qi = r_eval[qi_cols].fillna("__NA__").astype(str).agg("||".join, axis=1)
        s_qi = s_eval[qi_cols].fillna("__NA__").astype(str).agg("||".join, axis=1)
        r_qi_set = set(r_qi.tolist())
        matched_mask = s_qi.isin(r_qi_set)
        qi_match_rate = round(float(matched_mask.mean() * 100.0), 2)

        if attr_target:
            # Among QI matches, check how often synthetic sensitive value matches the modal real value
            modal_map = (
                pd.DataFrame({"qi": r_qi, "val": r_eval[attr_target].fillna("__NA__").astype(str)})
                .groupby("qi")["val"]
                .agg(lambda x: x.value_counts().index[0])
                .to_dict()
            )
            matched_idx = matched_mask[matched_mask].index
            if len(matched_idx) > 0:
                hits = sum(
                    1
                    for i in matched_idx
                    if str(s_eval.at[i, attr_target] if pd.notna(s_eval.at[i, attr_target]) else "__NA__")
                    == modal_map.get(s_qi.at[i])
                )
                attr_disclosure_rate = round((hits / len(matched_idx)) * 100.0, 2)

    # Composite Privacy Risk Score (0 = lowest heuristic risk, 100 = highest heuristic risk)
    dup_component = min(exact_dupe_rate * 3.0, 40.0)
    near_copy_component = min(near_copy_rate * 1.2, 25.0)
    nndr_component = min(low_nndr_rate * 0.4, 15.0)
    mia_component = min(mia_advantage * 25.0, 20.0)
    risk_score = round(float(np.clip(dup_component + near_copy_component + nndr_component + mia_component, 0.0, 100.0)), 2)

    if risk_score >= 55 or exact_dupe_rate >= 5.0:
        risk_level = "high"
    elif risk_score >= 25 or exact_dupe_rate > 0:
        risk_level = "moderate"
    else:
        risk_level = "low"

    warnings_list: list[str] = [
        "CRITICAL NOTICE: Synthetic data is NOT automatically anonymous or guaranteed privacy-safe. "
        "Re-identification, attribute inference, and memorization remain possible without formal privacy guarantees (e.g., differential privacy)."
    ]
    if exact_dupe_count > 0:
        warnings_list.append(
            f"Detected {exact_dupe_count:,} exact record match(es) ({exact_dupe_rate}%) between synthetic and real data. "
            "Do not share this synthetic dataset externally without further review."
        )
    if near_copy_rate >= 10:
        warnings_list.append(
            f"{near_copy_rate}% of synthetic records are unusually close to real records (potential memorization risk)."
        )
    if mia_advantage >= 0.25:
        warnings_list.append(
            "Elevated distance-based membership inference signal detected; inspect overfitting parameters (e.g. reduce epochs)."
        )
    if attr_disclosure_rate >= 65 and qi_cols:
        warnings_list.append(
            f"High attribute disclosure alignment ({attr_disclosure_rate}%) across proxy quasi-identifiers ({', '.join(qi_cols)})."
        )
    if subsampled:
        warnings_list.append(
            f"Distance metrics were computed on a deterministic subsample of up to {max_sample:,} records for performance."
        )

    limitations_list = [
        "Empirical privacy metrics evaluate observable similarity only; they do not provide a mathematical proof of privacy (unlike ε-differential privacy).",
        "Nearest-neighbor distances depend on feature scaling and encoding; categorical rarity or extreme outliers may distort risk estimates.",
        "This membership inference check is a heuristic distance-based proxy evaluated against the uploaded dataset, not a full shadow-model adversarial audit.",
        "Exact match checks round floating-point columns to 4 decimal places; subtle formatting differences will not appear as exact matches.",
        "Quasi-identifier and attribute disclosure risks require domain experts to designate true direct and indirect identifiers.",
    ]

    metrics = {
        "exact_duplication": {
            "count": exact_dupe_count,
            "rate_pct": exact_dupe_rate,
            "description": (
                "Counts synthetic rows that exactly match a real row across all shared columns. "
                "Any exact match is a direct memorization and disclosure red flag."
            ),
        },
        "nearest_neighbor_dcr": {
            "median_synth_to_real": round(median_dcr_sr, 4),
            "median_real_to_real_baseline": round(median_dcr_rr, 4),
            "p5_synth_to_real": round(dcr_p5_sr, 4),
            "p5_real_to_real_baseline": round(dcr_p5_rr, 4),
            "ratio_sr_to_rr": round(median_dcr_sr / max(median_dcr_rr, 1e-6), 3),
            "description": (
                "Distance to Closest Record (DCR) measures how close each synthetic record is to its nearest real record "
                "compared to the typical distance between two distinct real records. Higher ratios generally indicate less memorization."
            ),
        },
        "memorization_nndr": {
            "median_nndr": median_nndr,
            "low_nndr_rate_pct": low_nndr_rate,
            "near_copy_rate_pct": near_copy_rate,
            "description": (
                "Nearest Neighbor Distance Ratio (NNDR) compares a synthetic record's distance to its closest real record "
                "versus its second-closest real record. Values well below 0.5 suggest a synthetic record hugs one isolated real individual."
            ),
        },
        "membership_inference_proxy": {
            "auc": round(mia_auc, 4),
            "advantage": mia_advantage,
            "description": (
                "Heuristic test checking whether a distance-based distinguisher can tell synthetic-adjacent real records apart "
                "from baseline real records. An AUC near 0.50 suggests weak signal; higher values indicate potential leakage risk."
            ),
        },
        "attribute_disclosure": {
            "quasi_identifiers": qi_cols,
            "sensitive_column": attr_target,
            "qi_match_rate_pct": qi_match_rate,
            "sensitive_alignment_pct": attr_disclosure_rate,
            "description": (
                "Checks how often proxy quasi-identifier combinations match real records and whether the associated sensitive "
                "attribute aligns with the real record's most frequent value. Note: correlations alone can also drive alignment."
            ),
        },
    }

    return to_json_safe(
        {
            "overall_risk_level": risk_level,
            "risk_score": risk_score,
            "exact_duplicate_count": exact_dupe_count,
            "exact_duplicate_rate": exact_dupe_rate,
            "metrics": metrics,
            "warnings": warnings_list,
            "limitations": limitations_list,
        }
    )
