export interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Dataset {
  id: string;
  user_id: string;
  name: string;
  description?: string | null;
  original_filename: string;
  file_size_bytes: number;
  row_count: number;
  column_count: number;
  missing_values_count: number;
  duplicate_rows_count: number;
  numerical_columns: string[];
  categorical_columns: string[];
  column_dtypes: Record<string, string>;
  has_profile: boolean;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
}

export interface DatasetPreview {
  dataset_id: string;
  columns: string[];
  dtypes: Record<string, string>;
  rows: Record<string, unknown>[];
  total_rows: number;
  preview_rows: number;
  offset: number;
}

export interface SampleDatasetInfo {
  key: string;
  name: string;
  description: string;
  task_hint: string;
  target_column: string;
  rows: number;
  columns: number;
}

export interface ProfileData {
  general: {
    total_rows: number;
    total_columns: number;
    missing_values: number;
    missing_pct: number;
    duplicate_rows: number;
    duplicate_pct: number;
    memory_bytes: number;
    numerical_count: number;
    categorical_count: number;
    total_unique_values: number;
  };
  columns: {
    name: string;
    dtype: string;
    kind: 'numerical' | 'categorical';
    missing_count: number;
    missing_pct: number;
    unique_count: number;
    unique_pct: number;
  }[];
  numerical: {
    column: string;
    count: number;
    missing: number;
    mean: number;
    median: number;
    std: number;
    min: number;
    q25: number;
    q75: number;
    max: number;
    skewness: number;
    outlier_count: number;
    outlier_pct: number;
    histogram: { bin: string; start: number; end: number; count: number }[];
  }[];
  categorical: {
    column: string;
    unique_count: number;
    missing: number;
    most_common: string | null;
    most_common_pct: number;
    rare_count: number;
    rare_categories: string[];
    frequencies: { value: string; count: number; pct: number }[];
  }[];
  correlation: {
    columns: string[];
    matrix: number[][];
    top_pairs: { feature_a: string; feature_b: string; correlation: number }[];
  };
  outliers: {
    column: string;
    outlier_count: number;
    outlier_pct: number;
    lower_fence: number | null;
    upper_fence: number | null;
  }[];
  class_imbalance: {
    column: string;
    num_classes: number;
    majority_class: string;
    minority_class: string;
    majority_count: number;
    minority_count: number;
    imbalance_ratio: number;
    is_imbalanced: boolean;
    distribution: { label: string; count: number; pct: number }[];
  }[];
}

export type AlgorithmKey = 'gaussian_copula' | 'ctgan' | 'tvae' | 'smote';

export interface GenerationJob {
  id: string;
  user_id: string;
  dataset_id: string;
  dataset_name?: string | null;
  job_name: string;
  algorithm: AlgorithmKey;
  status: 'queued' | 'preparing' | 'training' | 'sampling' | 'evaluating' | 'completed' | 'failed';
  progress: number;
  status_message: string;
  requested_rows: number;
  generated_rows: number;
  random_seed: number;
  selected_columns: string[];
  parameters: Record<string, unknown>;
  missing_value_strategy: 'impute' | 'drop' | 'keep';
  target_column?: string | null;
  training_time_sec?: number | null;
  generation_time_sec?: number | null;
  execution_time_sec?: number | null;
  overall_quality_score?: number | null;
  error_message?: string | null;
  has_evaluation: boolean;
  has_privacy_report: boolean;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
}

export interface EvaluationResult {
  id: string;
  job_id: string;
  statistical_score: number;
  ml_utility_score?: number | null;
  overall_quality_score: number;
  target_column?: string | null;
  task_type?: 'classification' | 'regression' | null;
  statistical_details: {
    overall_score: number;
    column_distribution_score: number;
    correlation_similarity_score: number | null;
    mean_ks_statistic: number | null;
    mean_js_divergence: number | null;
    numerical_metrics: {
      column: string;
      similarity_score: number;
      ks_statistic: number;
      ks_p_value: number;
      js_divergence: number;
      real_mean: number;
      synth_mean: number;
      mean_diff: number;
      mean_rel_diff_pct: number;
      real_std: number;
      synth_std: number;
      std_diff: number;
    }[];
    categorical_metrics: {
      column: string;
      similarity_score: number;
      tvd: number;
      js_divergence: number;
      real_unique: number;
      synth_unique: number;
      category_coverage_pct: number;
    }[];
    distribution_comparisons: {
      column: string;
      kind: 'numerical' | 'categorical';
      bins: { label: string; real_pct: number; synth_pct: number }[];
    }[];
    correlation_comparison: {
      columns: string[];
      real_matrix: number[][];
      synth_matrix: number[][];
      diff_matrix: number[][];
      mean_abs_corr_diff?: number;
    };
  };
  ml_utility_details?: {
    available: boolean;
    reason?: string;
    task_type?: 'classification' | 'regression';
    target_column?: string;
    test_size?: number;
    real_train_rows?: number;
    real_test_rows?: number;
    synthetic_train_rows?: number;
    overall_utility_score?: number;
    methodology?: string;
    models?: {
      model: string;
      real: Record<string, number | null>;
      synthetic: Record<string, number | null>;
      utility_retention_pct: number;
    }[];
  } | null;
  created_at: string;
  updated_at: string;
}

export interface PrivacyReport {
  id: string;
  job_id: string;
  overall_risk_level: 'low' | 'moderate' | 'high';
  risk_score: number;
  exact_duplicate_count: number;
  exact_duplicate_rate: number;
  metrics: {
    exact_duplication: { count: number; rate_pct: number; description: string };
    nearest_neighbor_dcr: {
      median_synth_to_real: number;
      median_real_to_real_baseline: number;
      p5_synth_to_real: number;
      p5_real_to_real_baseline: number;
      ratio_sr_to_rr: number;
      description: string;
    };
    memorization_nndr: {
      median_nndr: number;
      low_nndr_rate_pct: number;
      near_copy_rate_pct: number;
      description: string;
    };
    membership_inference_proxy: {
      auc: number;
      advantage: number;
      description: string;
    };
    attribute_disclosure: {
      quasi_identifiers: string[];
      sensitive_column: string | null;
      qi_match_rate_pct: number;
      sensitive_alignment_pct: number;
      description: string;
    };
  };
  warnings: string[];
  limitations: string[];
  created_at: string;
  updated_at: string;
}

export interface BenchmarkEntry {
  algorithm: string;
  status: 'completed' | 'failed';
  dataset_rows?: number;
  training_time_sec?: number;
  generation_time_sec?: number;
  total_time_sec?: number;
  statistical_score?: number;
  correlation_score?: number | null;
  mean_ks_statistic?: number | null;
  mean_js_divergence?: number | null;
  ml_utility_score?: number | null;
  overall_quality_score?: number;
  privacy_risk_score?: number;
  privacy_risk_level?: string;
  exact_duplicate_rate?: number;
  near_copy_rate?: number;
  error?: string;
}

export interface BenchmarkResult {
  id: string;
  dataset_id: string;
  dataset_name?: string | null;
  name: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  algorithms: string[];
  num_rows: number;
  target_column?: string | null;
  results: BenchmarkEntry[];
  error_message?: string | null;
  execution_time_sec?: number | null;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
}

export interface HistoryItem {
  id: string;
  job_name: string;
  dataset_id: string;
  dataset_name: string;
  algorithm: AlgorithmKey;
  status: string;
  progress: number;
  requested_rows: number;
  generated_rows: number;
  random_seed: number;
  training_time_sec?: number | null;
  generation_time_sec?: number | null;
  execution_time_sec?: number | null;
  overall_quality_score?: number | null;
  statistical_score?: number | null;
  ml_utility_score?: number | null;
  privacy_risk_level?: string | null;
  privacy_risk_score?: number | null;
  error_message?: string | null;
  created_at: string;
  completed_at?: string | null;
}

export interface DashboardSummary {
  total_datasets: number;
  total_synthetic_records: number;
  total_generation_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  active_jobs: number;
  average_quality_score: number | null;
  uploads_over_time: { date: string; uploads: number }[];
  synthetic_records_over_time: { date: string; records: number }[];
  algorithm_usage: { algorithm: string; key: string; count: number }[];
  quality_trend: { job_name: string; date: string; algorithm: string; quality_score: number }[];
  dataset_distribution: { name: string; rows: number; columns: number; numerical: number; categorical: number }[];
  recent_activities: {
    id: string;
    action: string;
    entity_type: string;
    entity_id: string | null;
    description: string;
    created_at: string;
  }[];
  recent_reports: {
    job_id: string;
    job_name: string;
    dataset_name: string;
    algorithm: string;
    overall_quality_score: number;
    statistical_score: number;
    ml_utility_score: number | null;
    privacy_risk_level: string | null;
    created_at: string;
  }[];
}
