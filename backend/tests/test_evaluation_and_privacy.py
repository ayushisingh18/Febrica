import numpy as np
import pandas as pd
from app.evaluation.ml_utility import evaluate_ml_utility_tstr
from app.evaluation.statistical import evaluate_statistical_similarity
from app.privacy.analyzer import analyze_privacy_risk


def _make_pair(n: int = 160):
    rng = np.random.default_rng(123)
    x1 = rng.normal(0, 1, n)
    x2 = 0.7 * x1 + rng.normal(0, 0.5, n)
    cat = rng.choice(["A", "B"], size=n, p=[0.6, 0.4])
    y = ((x1 + 0.5 * x2 + rng.normal(0, 0.3, n)) > 0).astype(int)
    real = pd.DataFrame({"x1": x1, "x2": x2, "cat": cat, "target": y})
    synth = real.copy()
    synth["x1"] = synth["x1"] + rng.normal(0, 0.15, n)
    synth["x2"] = synth["x2"] + rng.normal(0, 0.15, n)
    return real, synth


def test_statistical_similarity_high_for_close_data():
    real, synth = _make_pair()
    res = evaluate_statistical_similarity(real, synth)
    assert 0 <= res["overall_score"] <= 100
    assert res["overall_score"] > 75
    assert res["mean_ks_statistic"] is not None
    assert len(res["numerical_metrics"]) == 3
    assert len(res["categorical_metrics"]) == 1


def test_tstr_classification_utility():
    real, synth = _make_pair()
    res = evaluate_ml_utility_tstr(real, synth, target_column="target")
    assert res["available"] is True
    assert res["task_type"] == "classification"
    assert len(res["models"]) == 3
    assert res["overall_utility_score"] > 60


def test_privacy_detects_exact_duplicates_and_warns():
    real, _ = _make_pair(80)
    priv = analyze_privacy_risk(real, real.copy())
    assert priv["exact_duplicate_count"] == 80
    assert priv["exact_duplicate_rate"] == 100.0
    assert priv["overall_risk_level"] == "high"
    assert len(priv["warnings"]) >= 2
    assert len(priv["limitations"]) >= 3
