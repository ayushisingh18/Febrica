# SynthForge

**AI-Powered Synthetic Data Generation, Evaluation & Privacy Analysis Platform**

SynthForge is a full-stack machine learning application built with **React + TypeScript + Vite + Tailwind CSS** and **FastAPI + SQLAlchemy + PostgreSQL + SDV + Scikit-learn + Imbalanced-learn**.

It enables users to upload real-world CSV datasets, run automated exploratory data analysis, train real generative models (`GaussianCopulaSynthesizer`, `CTGANSynthesizer`, `TVAESynthesizer`, and `SMOTE` for imbalanced classification), evaluate statistical similarity and **Train-on-Synthetic, Test-on-Real (TSTR)** ML utility, audit empirical privacy risks, benchmark algorithms head-to-head, and export PDF/JSON evaluation reports.

---

## Architecture

```text
SynthForge/
├── backend/
│   ├── alembic/                # Database migrations (0001_initial_schema)
│   ├── app/
│   │   ├── api/                # Modular FastAPI routers (/api/auth, datasets, profiling,
│   │   │                       #   synthetic, evaluation, privacy, benchmark, history, reports)
│   │   ├── core/               # Config (.env), bcrypt + JWT security, safe file storage
│   │   ├── database/           # SQLAlchemy 2.0 engine & session management
│   │   ├── models/             # 7 UUID-keyed relational tables
│   │   ├── schemas/            # Pydantic request/response contracts
│   │   ├── profiling/          # Automated EDA (stats, histograms, correlations, IQR, imbalance)
│   │   ├── synthetic/          # SDV GaussianCopula, CTGAN, TVAE & SMOTE + joblib store
│   │   ├── evaluation/         # Statistical similarity (KS, JS, TVD, corr) & TSTR ML utility
│   │   ├── privacy/            # Exact match, DCR, NNDR, MIA proxy & attribute disclosure
│   │   ├── services/           # ThreadPoolExecutor job runner, activity logs, samples, PDF reports
│   │   ├── utils/              # Strict CSV validation & sanitization
│   │   └── main.py             # FastAPI app, CORS, rate limit middleware, stale job recovery
│   ├── tests/                  # Pytest unit tests
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── charts/             # Correlation heatmap & divergence visualizations
│   │   ├── components/         # Reusable UI primitives & ProtectedRoute
│   │   ├── hooks/              # AuthContext (JWT session)
│   │   ├── layouts/            # Responsive dark navy/charcoal SaaS shell
│   │   ├── pages/              # Dashboard, Datasets, Profiling, Generate, Evaluation,
│   │   │                       #   Privacy, Benchmark, History, Settings, Login, Register
│   │   ├── services/           # Typed Axios API client with blob downloads
│   │   ├── types/              # TypeScript domain types
│   │   └── utils/              # Formatters & error helpers
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml          # PostgreSQL 16 + FastAPI + Nginx frontend
└── .env.example
```

---

## Database Schema (PostgreSQL / SQLAlchemy + Alembic)

1. `users` — UUID PK, unique email, full name, bcrypt password hash, role, active flag, timestamps
2. `datasets` — UUID PK, owner FK, file metadata, row/col counts, feature classification, JSON EDA profile
3. `generation_jobs` — UUID PK, owner/dataset FKs, algorithm, status, progress, seed, columns, hyperparameters, timings, quality score, error message
4. `evaluation_results` — UUID PK, job FK (unique), statistical score, ML utility score, overall quality summary, full JSON details
5. `privacy_reports` — UUID PK, job FK (unique), risk level, risk score, exact dupes, metrics JSON, warnings & limitations
6. `benchmark_results` — UUID PK, owner/dataset FKs, compared algorithms, results JSON, execution duration
7. `activity_logs` — UUID PK, user FK, action, entity type/id, description, metadata JSON

---

## Quick Start with Docker (Recommended)

Docker runs PostgreSQL 16, the full ML backend (SDV, PyTorch, CTGAN, TVAE, SMOTE, Scikit-learn), and the compiled React frontend together with zero host DLL restrictions:

```powershell
# 1. Copy environment template
Copy-Item .env.example .env

# 2. Build and start all services
docker compose up --build
```

Open:
- **Frontend:** http://localhost:3000
- **API Docs (Swagger):** http://localhost:8000/api/docs
- **Health Check:** http://localhost:8000/api/health

---

## Local Development on Windows (PowerShell)

### 1. Backend Setup

```powershell
# Create Python 3.12 virtual environment (using uv or py -3.12)
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Configure environment (defaults to SQLite for quick dev, or set PostgreSQL DATABASE_URL)
Copy-Item .env.example .env

# Run database migrations
alembic upgrade head

# Start FastAPI backend
uvicorn app.main:app --reload --port 8000
```

> **Windows Smart App Control Note:** On Windows 11 machines with **Smart App Control / Application Control policy** enabled, freshly downloaded unsigned C-extension `.pyd` binaries (such as PyTorch `torch._C`, `sklearn`, or `sqlalchemy` cython extensions) inside a user/OneDrive virtual environment may be blocked with:
> `ImportError: DLL load failed ... An Application Control policy has blocked this file.`
> If you hit this OS restriction locally, run the backend inside **Docker** (`docker compose up --build`) or **WSL2**, where Linux wheels load cleanly without Windows DLL policy interference.

### 2. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** (Vite proxies `/api` automatically to `http://127.0.0.1:8000`).

### 3. Running Unit Tests

```powershell
cd backend
.\.venv\Scripts\pytest -v
```

---

## Sample Datasets

Built-in deterministic sample datasets are generated automatically into `backend/sample_data/` and can be imported in one click from the **Datasets** page:

- **Telecom Customer Churn** (`customer_churn.csv`) — 800 rows, mixed numerical & categorical with realistic missing values; ideal for Gaussian Copula, CTGAN, TVAE, and classification TSTR evaluation.
- **Credit Risk Default (Imbalanced)** (`credit_risk_imbalanced.csv`) — 750 rows, imbalanced binary target (`default`); designed to demonstrate **SMOTE** minority-class oversampling.
- **Metropolitan Housing Prices** (`housing_prices.csv`) — 700 rows, continuous target (`price`); ideal for regression TSTR evaluation (Linear Regression, Decision Tree, Random Forest).

---

## Important Limitations & Privacy Notice

- **SMOTE** is strictly an imbalanced-classification minority-class oversampler via feature-space interpolation. It is **not** a general-purpose full-dataset generator.
- **Synthetic data is never automatically anonymous or guaranteed privacy-safe.** SynthForge reports empirical indicators (exact match count, DCR, NNDR, distance-based membership inference proxy, and quasi-identifier attribute disclosure alignment) alongside explicit warnings and limitations. Formal guarantees require mathematically calibrated privacy mechanisms such as differential privacy.
- **Overall quality score** is a weighted summary (`0.6 × statistical_similarity + 0.4 × ml_utility_score` when ML utility is available). Always inspect per-column KS/JS metrics, correlation errors, and individual TSTR model comparisons.
