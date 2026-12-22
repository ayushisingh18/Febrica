import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Download,
  Eye,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { datasetsApi, syntheticApi } from '../services/api';
import { useTranslation } from '../i18n';
import type { AlgorithmKey, Dataset, GenerationJob } from '../types';
import { extractApiError, formatAlgorithm, formatDuration } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  Modal,
  PageHeader,
  ProgressBar,
  StatusBadge,
} from '../components/ui';

const ALGO_KEYS: AlgorithmKey[] = ['gaussian_copula', 'ctgan', 'tvae', 'smote'];
const ACTIVE_STATUSES = new Set(['queued', 'preparing', 'training', 'sampling', 'evaluating']);

export function GeneratePage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [datasetId, setDatasetId] = useState(searchParams.get('dataset') || '');
  const [jobName, setJobName] = useState('');
  const [algorithm, setAlgorithm] = useState<AlgorithmKey>('gaussian_copula');
  const [numRows, setNumRows] = useState(500);
  const [randomSeed, setRandomSeed] = useState(42);
  const [missingStrategy, setMissingStrategy] = useState<'impute' | 'drop' | 'keep'>('impute');
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [targetColumn, setTargetColumn] = useState('');
  const [epochs, setEpochs] = useState(50);
  const [batchSize, setBatchSize] = useState(200);
  const [defaultDist, setDefaultDist] = useState('beta');
  const [kNeighbors, setKNeighbors] = useState(5);
  const [smoteMode, setSmoteMode] = useState<'synthetic_only' | 'balanced_dataset'>('balanced_dataset');
  const [autoEvaluate, setAutoEvaluate] = useState(true);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<{ columns: string[]; rows: Record<string, unknown>[]; total_rows: number } | null>(null);
  const [previewTitle, setPreviewTitle] = useState('');

  const activeDataset = useMemo(() => datasets.find((d) => d.id === datasetId) || null, [datasets, datasetId]);
  const allColumns = useMemo(
    () => (activeDataset ? [...activeDataset.numerical_columns, ...activeDataset.categorical_columns] : []),
    [activeDataset]
  );

  useEffect(() => {
    (async () => {
      try {
        const [ds, jb] = await Promise.all([datasetsApi.list(), syntheticApi.listJobs()]);
        setDatasets(ds);
        setJobs(jb);
        const param = searchParams.get('dataset');
        const initId = param && ds.some((d) => d.id === param) ? param : ds[0]?.id || '';
        setDatasetId((prev) => prev || initId);
      } catch (err) {
        setError(extractApiError(err, t('common.error')));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!activeDataset) return;
    const cols = [...activeDataset.numerical_columns, ...activeDataset.categorical_columns];
    setSelectedColumns(cols);
    setNumRows(Math.max(100, activeDataset.row_count));
    setJobName(`${activeDataset.name} — ${formatAlgorithm(algorithm)}`);
    const guessed =
      activeDataset.categorical_columns[activeDataset.categorical_columns.length - 1] ||
      cols[cols.length - 1] ||
      '';
    setTargetColumn((prev) => (cols.includes(prev) ? prev : guessed));
  }, [activeDataset?.id]);

  useEffect(() => {
    const hasActive = jobs.some((j) => ACTIVE_STATUSES.has(j.status));
    if (!hasActive) return;
    const timer = window.setInterval(async () => {
      try {
        setJobs(await syntheticApi.listJobs());
      } catch {
        // Ignore transient poll blip
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [jobs]);

  const toggleColumn = (col: string) => {
    setSelectedColumns((prev) => (prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDataset) return;
    if (selectedColumns.length < 2) {
      setError(t('generate.selectTwoColsError'));
      return;
    }
    if (algorithm === 'smote' && !targetColumn) {
      setError(t('generate.smoteTargetError'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const parameters: Record<string, unknown> = {};
      if (algorithm === 'gaussian_copula') {
        parameters.default_distribution = defaultDist;
        parameters.enforce_min_max_values = true;
      } else if (algorithm === 'ctgan' || algorithm === 'tvae') {
        parameters.epochs = epochs;
        parameters.batch_size = batchSize;
        parameters.enforce_min_max_values = true;
      } else if (algorithm === 'smote') {
        parameters.k_neighbors = kNeighbors;
        parameters.smote_output_mode = smoteMode;
      }

      const job = await syntheticApi.generate({
        dataset_id: activeDataset.id,
        job_name: jobName.trim() || `${activeDataset.name} ${formatAlgorithm(algorithm)}`,
        algorithm,
        num_rows: numRows,
        random_seed: randomSeed,
        selected_columns: selectedColumns,
        missing_value_strategy: missingStrategy,
        target_column: targetColumn || null,
        auto_evaluate: autoEvaluate,
        parameters,
      });
      setJobs((prev) => [job, ...prev]);
    } catch (err) {
      setError(extractApiError(err, t('generate.startError')));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreview = async (job: GenerationJob) => {
    setPreviewTitle(job.job_name);
    setPreviewOpen(true);
    setPreviewData(null);
    try {
      setPreviewData(await syntheticApi.preview(job.id, 40));
    } catch (err) {
      setError(extractApiError(err, t('generate.previewError')));
      setPreviewOpen(false);
    }
  };

  if (loading) return <LoadingState label={t('generate.loading')} />;

  if (datasets.length === 0) {
    return (
      <div>
        <PageHeader title={t('generate.title')} description={t('generate.subtitle')} />
        <EmptyState
          icon={Sparkles}
          title={t('generate.emptyTitle')}
          description={t('generate.emptyDescription')}
          action={
            <Link to="/datasets">
              <Button>{t('dashboard.goToDatasets')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title={t('generate.title')} description={t('generate.subtitle')} />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold text-[#17243A]">{t('generate.step1')}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {ALGO_KEYS.map((key) => {
                const selected = algorithm === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setAlgorithm(key);
                      if (activeDataset) {
                        setJobName(`${activeDataset.name} — ${formatAlgorithm(key)}`);
                      }
                    }}
                    className={`rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#17243A] bg-[#F7F5EF]'
                        : 'border-[#E5E1D8] bg-white hover:border-[#CFC9BB]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#17243A]">
                        {t(`generate.algos.${key}.name`)}
                      </span>
                      <Badge tone={key === 'smote' ? 'amber' : selected ? 'navy' : 'neutral'}>
                        {t(`generate.algos.${key}.tag`)}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#606875]">
                      {t(`generate.algos.${key}.desc`)}
                    </p>
                  </button>
                );
              })}
            </div>

            {algorithm === 'smote' && (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#ECD6AF] bg-[#FDF6E9] p-3 text-xs text-[#7A4E0F]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A6314]" />
                <div>
                  <strong>{t('generate.smoteNoticeTitle')}</strong> {t('generate.smoteNoticeBody')}
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold text-[#17243A]">{t('generate.step2')}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#263650]">{t('generate.sourceDataset')}</label>
                <select
                  value={datasetId}
                  onChange={(e) => setDatasetId(e.target.value)}
                  className="fb-input w-full px-3 py-2 text-sm"
                >
                  {datasets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.row_count.toLocaleString()} {t('common.rows')} × {d.column_count} {t('common.cols')})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#263650]">{t('generate.jobName')}</label>
                <input
                  type="text"
                  required
                  value={jobName}
                  onChange={(e) => setJobName(e.target.value)}
                  className="fb-input w-full px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#263650]">
                  {algorithm === 'smote' ? t('generate.numRowsSmote') : t('generate.numRows')}
                </label>
                <input
                  type="number"
                  min={10}
                  max={100000}
                  value={numRows}
                  onChange={(e) => setNumRows(Number(e.target.value))}
                  className="fb-input font-tabular w-full px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#263650]">{t('generate.randomSeed')}</label>
                <input
                  type="number"
                  min={0}
                  value={randomSeed}
                  onChange={(e) => setRandomSeed(Number(e.target.value))}
                  className="fb-input font-tabular w-full px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#263650]">{t('generate.missingStrategy')}</label>
                <select
                  value={missingStrategy}
                  onChange={(e) => setMissingStrategy(e.target.value as 'impute' | 'drop' | 'keep')}
                  className="fb-input w-full px-3 py-2 text-sm"
                >
                  <option value="impute">{t('generate.missingImpute')}</option>
                  <option value="drop">{t('generate.missingDrop')}</option>
                  <option value="keep">{t('generate.missingKeep')}</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#263650]">
                  {t('generate.targetColumn')}{' '}
                  <span className="font-normal text-[#898B8D]">
                    {algorithm === 'smote' ? t('generate.targetRequired') : t('generate.targetHint')}
                  </span>
                </label>
                <select
                  value={targetColumn}
                  onChange={(e) => setTargetColumn(e.target.value)}
                  className="fb-input w-full px-3 py-2 text-sm"
                >
                  <option value="">{t('common.autoDetect')}</option>
                  {allColumns.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>

              {algorithm === 'gaussian_copula' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#263650]">{t('generate.marginalDist')}</label>
                  <select
                    value={defaultDist}
                    onChange={(e) => setDefaultDist(e.target.value)}
                    className="fb-input w-full px-3 py-2 text-sm"
                  >
                    <option value="beta">Beta</option>
                    <option value="norm">Normal (Gaussian)</option>
                    <option value="truncnorm">Truncated Normal</option>
                    <option value="uniform">Uniform</option>
                    <option value="gamma">Gamma</option>
                    <option value="gaussian_kde">Gaussian KDE</option>
                  </select>
                </div>
              )}

              {(algorithm === 'ctgan' || algorithm === 'tvae') && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#263650]">{t('generate.epochs')}</label>
                    <input
                      type="number"
                      min={5}
                      max={500}
                      value={epochs}
                      onChange={(e) => setEpochs(Number(e.target.value))}
                      className="fb-input font-tabular w-full px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#263650]">{t('generate.batchSize')}</label>
                    <input
                      type="number"
                      min={20}
                      step={10}
                      value={batchSize}
                      onChange={(e) => setBatchSize(Number(e.target.value))}
                      className="fb-input font-tabular w-full px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </>
              )}

              {algorithm === 'smote' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#263650]">{t('generate.kNeighbors')}</label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={kNeighbors}
                      onChange={(e) => setKNeighbors(Number(e.target.value))}
                      className="fb-input font-tabular w-full px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#263650]">{t('generate.smoteMode')}</label>
                    <select
                      value={smoteMode}
                      onChange={(e) => setSmoteMode(e.target.value as 'synthetic_only' | 'balanced_dataset')}
                      className="fb-input w-full px-3 py-2 text-sm"
                    >
                      <option value="balanced_dataset">{t('generate.smoteBalanced')}</option>
                      <option value="synthetic_only">{t('generate.smoteSynthOnly')}</option>
                    </select>
                  </div>
                </>
              )}
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-[#263650]">
                  {t('generate.selectedColumns', { selected: selectedColumns.length, total: allColumns.length })}
                </label>
                <div className="flex gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedColumns(allColumns)}
                    className="font-medium text-[#17243A] hover:underline cursor-pointer"
                  >
                    {t('generate.selectAll')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedColumns([])}
                    className="text-[#898B8D] hover:text-[#17243A] cursor-pointer"
                  >
                    {t('generate.clearAll')}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {allColumns.map((col) => {
                  const active = selectedColumns.includes(col);
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => toggleColumn(col)}
                      className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer ${
                        active
                          ? 'border-[#17243A] bg-[#17243A] text-[#F7F5EF]'
                          : 'border-[#E5E1D8] bg-[#FAF9F5] text-[#606875] hover:border-[#CFC9BB]'
                      }`}
                    >
                      {col}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E1D8] pt-4">
              <label className="flex items-center gap-2 text-xs text-[#263650] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEvaluate}
                  onChange={(e) => setAutoEvaluate(e.target.checked)}
                  className="rounded border-[#CFC9BB] text-[#17243A] accent-[#17243A]"
                />
                {t('generate.autoEvaluate')}
              </label>

              <Button type="submit" loading={submitting} size="lg">
                <Sparkles className="h-4 w-4" /> {t('generate.startBtn')}
              </Button>
            </div>
          </Card>
        </div>

        {/* Right: Jobs */}
        <div className="xl:col-span-5">
          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold text-[#17243A]">{t('generate.recentJobs')}</h2>
            {jobs.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#898B8D]">{t('generate.noJobs')}</p>
            ) : (
              <div className="space-y-3">
                {jobs.slice(0, 8).map((job) => (
                  <div
                    key={job.id}
                    className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F5] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#17243A]">{job.job_name}</p>
                        <p className="mt-0.5 text-[11px] text-[#606875]">
                          {formatAlgorithm(job.algorithm)} · {job.dataset_name || t('common.dataset')}
                        </p>
                      </div>
                      <StatusBadge status={job.status} />
                    </div>

                    {ACTIVE_STATUSES.has(job.status) && (
                      <div className="mt-3">
                        <div className="mb-1 flex justify-between text-[11px] text-[#606875]">
                          <span>{job.status_message}</span>
                          <span className="font-mono">{job.progress}%</span>
                        </div>
                        <ProgressBar value={job.progress} />
                      </div>
                    )}

                    {job.status === 'failed' && job.error_message && (
                      <p className="mt-2 rounded border border-[#EAC6C6] bg-[#FCEEEE] px-2.5 py-1.5 text-[11px] text-[#7F1D1D]">
                        {job.error_message}
                      </p>
                    )}

                    {job.status === 'completed' && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E1D8] pt-2.5 text-[11px]">
                        <div className="font-tabular font-mono text-[#606875]">
                          {job.generated_rows.toLocaleString()} {t('common.rows')} · {formatDuration(job.execution_time_sec)}
                          {job.overall_quality_score !== null && job.overall_quality_score !== undefined && (
                            <span className="ml-2 font-semibold text-[#1E6B4B]">
                              {job.overall_quality_score.toFixed(1)}%
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handlePreview(job)}
                            title={t('common.preview')}
                            className="rounded p-1 text-[#606875] hover:bg-[#E5E1D8] hover:text-[#17243A] cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/evaluation?job=${job.id}`)}
                            title={t('nav.evaluation')}
                            className="rounded p-1 text-[#606875] hover:bg-[#E5E1D8] hover:text-[#17243A] cursor-pointer"
                          >
                            <BarChart3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/privacy?job=${job.id}`)}
                            title={t('nav.privacy')}
                            className="rounded p-1 text-[#606875] hover:bg-[#E5E1D8] hover:text-[#9A6314] cursor-pointer"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => syntheticApi.download(job.id, job.job_name)}
                            title={t('common.download')}
                            className="rounded p-1 text-[#606875] hover:bg-[#E5E1D8] hover:text-[#1E6B4B] cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </form>

      <Modal
        open={previewOpen}
        title={`${t('generate.previewTitle')} — ${previewTitle}`}
        onClose={() => setPreviewOpen(false)}
        maxWidth="max-w-5xl"
      >
        {!previewData ? (
          <LoadingState />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#E5E1D8]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E1D8] bg-[#FAF9F5]">
                  {previewData.columns.map((c) => (
                    <th key={c} className="whitespace-nowrap px-3 py-2 font-semibold text-[#17243A]">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE4]">
                {previewData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#FAF9F5]">
                    {previewData.columns.map((c) => (
                      <td key={c} className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-[#263650]">
                        {row[c] === null || row[c] === undefined ? 'null' : String(row[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
