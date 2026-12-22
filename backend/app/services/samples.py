from pathlib import Path
from typing import Any
import numpy as np
import pandas as pd

SAMPLE_DIR = Path(__file__).resolve().parents[2] / "sample_data"

SAMPLE_CATALOG: dict[str, dict[str, Any]] = {
    "customer_churn": {
        "key": "customer_churn",
        "filename": "customer_churn.csv",
        "name": "Telecom Customer Churn",
        "description": "Mixed numerical & categorical customer subscription dataset suited for Gaussian Copula, CTGAN, TVAE, and classification TSTR evaluation.",
        "task_hint": "Binary Classification",
        "target_column": "churn",
        "rows": 800,
        "columns": 10,
    },
    "credit_risk_imbalanced": {
        "key": "credit_risk_imbalanced",
        "filename": "credit_risk_imbalanced.csv",
        "name": "Credit Risk Default (Imbalanced)",
        "description": "Heavily imbalanced (~12% default) lending dataset designed to demonstrate SMOTE minority-class oversampling and privacy risk analysis.",
        "task_hint": "Imbalanced Classification (SMOTE)",
        "target_column": "default",
        "rows": 750,
        "columns": 9,
    },
    "housing_prices": {
        "key": "housing_prices",
        "filename": "housing_prices.csv",
        "name": "Metropolitan Housing Prices",
        "description": "Continuous target real-estate dataset for regression TSTR benchmarking (Linear Regression, Decision Tree, Random Forest).",
        "task_hint": "Regression",
        "target_column": "price",
        "rows": 700,
        "columns": 9,
    },
}


def ensure_sample_datasets() -> None:
    """Deterministically generate realistic CSV sample datasets if not yet present."""
    SAMPLE_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Telecom Customer Churn (800 rows)
    p1 = SAMPLE_DIR / "customer_churn.csv"
    if not p1.exists():
        rng = np.random.default_rng(101)
        n = 800
        tenure = rng.integers(1, 72, size=n)
        contract = rng.choice(["Month-to-month", "One year", "Two year"], size=n, p=[0.52, 0.25, 0.23])
        internet = rng.choice(["Fiber optic", "DSL", "None"], size=n, p=[0.46, 0.36, 0.18])
        payment = rng.choice(
            ["Electronic check", "Credit card", "Bank transfer", "Mailed check"],
            size=n,
            p=[0.35, 0.24, 0.22, 0.19],
        )
        monthly = np.where(
            internet == "Fiber optic",
            rng.normal(86, 15, n),
            np.where(internet == "DSL", rng.normal(54, 11, n), rng.normal(24, 5, n)),
        )
        monthly = np.clip(np.round(monthly, 2), 18.0, 128.0)
        total = np.round(monthly * tenure + rng.normal(0, 45, n), 2)
        total = np.maximum(monthly, total)
        age = np.clip(rng.normal(42, 14, n).astype(int), 19, 78)
        support_calls = rng.poisson(1.8, n)
        paperless = rng.choice(["Yes", "No"], size=n, p=[0.6, 0.4])
        logit = (
            -1.4
            + 1.3 * (contract == "Month-to-month")
            - 0.7 * (contract == "Two year")
            + 0.025 * monthly
            - 0.032 * tenure
            + 0.28 * support_calls
            + 0.45 * (internet == "Fiber optic")
        )
        prob = 1.0 / (1.0 + np.exp(-logit))
        churn = np.where(rng.uniform(0, 1, n) < prob, "Yes", "No")
        df = pd.DataFrame(
            {
                "age": age,
                "tenure_months": tenure,
                "monthly_charges": monthly,
                "total_charges": total,
                "support_calls": support_calls,
                "contract_type": contract,
                "internet_service": internet,
                "payment_method": payment,
                "paperless_billing": paperless,
                "churn": churn,
            }
        )
        # Inject a few realistic missing values to exercise profiling & imputation
        miss_idx = rng.choice(n, size=14, replace=False)
        df.loc[miss_idx[:8], "total_charges"] = np.nan
        df.loc[miss_idx[8:], "internet_service"] = np.nan
        df.to_csv(p1, index=False)

    # 2. Credit Risk Default (Imbalanced ~12% default, 750 rows)
    p2 = SAMPLE_DIR / "credit_risk_imbalanced.csv"
    if not p2.exists():
        rng = np.random.default_rng(202)
        n = 750
        age = np.clip(rng.normal(38, 11, n).astype(int), 21, 70)
        income = np.clip(np.round(rng.lognormal(11.0, 0.52, n), 0), 22000, 260000)
        loan_amount = np.clip(np.round(rng.normal(18500, 9500, n), 0), 2000, 60000)
        credit_score = np.clip(rng.normal(675, 72, n).astype(int), 430, 845)
        dti = np.clip(np.round((loan_amount / (income + 1)) * 100 + rng.normal(10, 6, n), 2), 2.0, 58.0)
        employment_years = np.clip(rng.exponential(6.5, n).astype(int), 0, 35)
        home = rng.choice(["RENT", "MORTGAGE", "OWN"], size=n, p=[0.46, 0.41, 0.13])
        purpose = rng.choice(
            ["debt_consolidation", "home_improvement", "auto", "medical", "small_business"],
            size=n,
            p=[0.42, 0.18, 0.16, 0.13, 0.11],
        )
        logit = (
            -2.1
            - 0.015 * (credit_score - 650)
            + 0.06 * (dti - 18)
            + 0.5 * (purpose == "small_business")
            - 0.08 * employment_years
        )
        prob = 1.0 / (1.0 + np.exp(-logit))
        default = np.where(rng.uniform(0, 1, n) < prob, 1, 0)
        df = pd.DataFrame(
            {
                "age": age,
                "annual_income": income,
                "loan_amount": loan_amount,
                "credit_score": credit_score,
                "debt_to_income": dti,
                "employment_years": employment_years,
                "home_ownership": home,
                "loan_purpose": purpose,
                "default": default,
            }
        )
        df.to_csv(p2, index=False)

    # 3. Metropolitan Housing Prices (Regression, 700 rows)
    p3 = SAMPLE_DIR / "housing_prices.csv"
    if not p3.exists():
        rng = np.random.default_rng(303)
        n = 700
        sqft = np.clip(rng.normal(1950, 620, n).astype(int), 650, 4800)
        bedrooms = np.clip((sqft // 620) + rng.integers(-1, 2, n), 1, 6)
        bathrooms = np.clip(np.round(bedrooms * 0.75 + rng.uniform(0, 0.8, n), 1), 1.0, 5.0)
        year_built = rng.integers(1955, 2025, size=n)
        lot_size = np.clip(np.round(rng.lognormal(8.8, 0.55, n), 0), 1800, 28000)
        distance_km = np.clip(np.round(rng.exponential(9.5, n) + 1.0, 1), 1.0, 42.0)
        neighborhood = rng.choice(["Downtown", "Suburb", "Lakeside", "Industrial", "Historic"], size=n, p=[0.22, 0.34, 0.16, 0.12, 0.16])
        garage = rng.choice(["Yes", "No"], size=n, p=[0.74, 0.26])
        nbhd_bonus = np.select(
            [neighborhood == "Lakeside", neighborhood == "Downtown", neighborhood == "Historic", neighborhood == "Suburb"],
            [145000, 95000, 65000, 25000],
            default=-45000,
        )
        price = (
            90000
            + 165 * sqft
            + 18000 * bedrooms
            + 26000 * bathrooms
            + 1150 * (year_built - 1960)
            + 4.5 * lot_size
            - 3800 * distance_km
            + 24000 * (garage == "Yes")
            + nbhd_bonus
            + rng.normal(0, 32000, n)
        )
        price = np.clip(np.round(price, -2), 85000, 1850000)
        df = pd.DataFrame(
            {
                "sqft": sqft,
                "bedrooms": bedrooms,
                "bathrooms": bathrooms,
                "year_built": year_built,
                "lot_size_sqft": lot_size,
                "distance_to_center_km": distance_km,
                "neighborhood": neighborhood,
                "has_garage": garage,
                "price": price,
            }
        )
        df.to_csv(p3, index=False)


def get_sample_path(key: str) -> Path:
    ensure_sample_datasets()
    meta = SAMPLE_CATALOG.get(key)
    if not meta:
        raise KeyError(f"Unknown sample dataset: {key}")
    return SAMPLE_DIR / meta["filename"]
