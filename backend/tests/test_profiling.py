import numpy as np
import pandas as pd
from app.profiling.profiler import profile_dataframe


def test_profile_dataframe_stats_and_imbalance():
    rng = np.random.default_rng(0)
    n = 120
    df = pd.DataFrame(
        {
            "age": np.concatenate([rng.normal(35, 8, n - 1), [120.0]]),
            "income": rng.normal(60000, 12000, n),
            "segment": rng.choice(["A", "B", "C"], size=n, p=[0.6, 0.35, 0.05]),
            "target": np.concatenate([np.zeros(105, dtype=int), np.ones(15, dtype=int)]),
        }
    )
    df.loc[0, "income"] = np.nan
    profile = profile_dataframe(df)

    assert profile["general"]["total_rows"] == n
    assert profile["general"]["total_columns"] == 4
    assert profile["general"]["missing_values"] == 1
    assert len(profile["numerical"]) == 3
    assert len(profile["categorical"]) == 1
    assert len(profile["correlation"]["columns"]) == 3
    target_imb = next(c for c in profile["class_imbalance"] if c["column"] == "target")
    assert target_imb["is_imbalanced"] is True
    assert target_imb["imbalance_ratio"] == 7.0
