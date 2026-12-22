import numpy as np
import pandas as pd
import pytest
from app.synthetic.engine import generate_synthetic_data


def _sample_df(n: int = 120) -> pd.DataFrame:
    rng = np.random.default_rng(42)
    age = rng.integers(20, 65, size=n)
    income = np.round(35000 + age * 800 + rng.normal(0, 6000, n), 2)
    city = rng.choice(["North", "South", "East"], size=n, p=[0.5, 0.3, 0.2])
    target = np.concatenate([np.zeros(int(n * 0.8), dtype=int), np.ones(n - int(n * 0.8), dtype=int)])
    rng.shuffle(target)
    return pd.DataFrame({"age": age, "income": income, "city": city, "target": target})


def test_gaussian_copula_generation():
    df = _sample_df()
    out = generate_synthetic_data(df, algorithm="gaussian_copula", num_rows=60, random_seed=42)
    assert len(out.synthetic_df) == 60
    assert list(out.synthetic_df.columns) == list(df.columns)
    assert out.training_time_sec >= 0


def test_ctgan_generation():
    df = _sample_df(100)
    out = generate_synthetic_data(
        df, algorithm="ctgan", num_rows=40, random_seed=7, parameters={"epochs": 5, "batch_size": 50}
    )
    assert len(out.synthetic_df) == 40
    assert set(out.synthetic_df.columns) == set(df.columns)


def test_tvae_generation():
    df = _sample_df(100)
    out = generate_synthetic_data(
        df, algorithm="tvae", num_rows=40, random_seed=7, parameters={"epochs": 5, "batch_size": 50}
    )
    assert len(out.synthetic_df) == 40
    assert set(out.synthetic_df.columns) == set(df.columns)


def test_smote_oversampling_requires_target():
    df = _sample_df()
    with pytest.raises(ValueError, match="target column"):
        generate_synthetic_data(df, algorithm="smote", num_rows=50, target_column=None)


def test_smote_balanced_output():
    df = _sample_df(120)
    out = generate_synthetic_data(
        df,
        algorithm="smote",
        num_rows=100,
        target_column="target",
        parameters={"k_neighbors": 3, "smote_output_mode": "balanced_dataset"},
    )
    counts = out.synthetic_df["target"].value_counts()
    assert counts.iloc[0] == counts.iloc[1]
    assert "disclaimer" in out.notes
