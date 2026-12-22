import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, FileJson, FileText, Play } from 'lucide-react';
import { evaluationApi, reportsApi, syntheticApi } from '../services/api';
import { useTranslation } from '../i18n';
import type { EvaluationResult, GenerationJob } from '../types';
import { extractApiError, formatAlgorithm } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  StatCard,
} from '../components/ui';
import { CorrelationHeatmap } from '../charts/HeatmapChart';

const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E5E1D8',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#17243A',
};

export function EvaluationPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState(searchParams.get('job') || '');
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDistCol, setSelectedDistCol] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const list = (await syntheticApi.listJobs()).filter((j) => j.status === 'completed');
        setJobs(list);
        const param = searchParams.get('job');
        const init = param && list.some((j) => j.id === param) ? param : list[0]?.id || '';
        setSelectedJobId(init);
      } catch (err) {
        setError(extractApiError(err, t('evaluation.loadError')));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedJobId) return;
    setSearchParams({ job: selectedJobId }, { replace: true });
    (async () => {
      setError(null);
      try {
        const ev = await evaluationApi.get(selectedJobId);
        setEvaluation(ev);
        setSelectedDistCol(ev.statistical_details.distribution_comparisons?.[0]?.column || '');
      } catch {
        setEvaluation(null);
      }
    })();
  }, [selectedJobId]);

  const handleRunEval = async () => {
    if (!selectedJobId) return;
    setRunning(true);
    setError(null);
    try {
      const ev = await evaluationApi.run({ job_id: selectedJobId, run_ml_utility: true });
      setEvaluation(ev);
      setSelectedDistCol(ev.statistical_details.distribution_comparisons?.[0]?.column || '');
    } catch (err) {
      setError(extractApiError(err, t('evaluation.runError')));
    } finally {
      setRunning(false);
    }
  };

  const selectedJob = jobs.find((j) => j.id === selectedJobId);
  const activeDist = evaluation?.statistical_details.distribution_comparisons?.find(
    (d) => d.column === selectedDistCol
  );

  if (loading) return <LoadingState label={t('evaluation.loading')} />;

  if (jobs.length === 0) {
    return (
      <div>
        <PageHeader title={t('evaluation.title')} description={t('evaluation.subtitle')} />
        <EmptyState
          icon={BarChart3}
          title={t('evaluation.emptyJobsTitle')}
          description={t('evaluation.emptyJobsDesc')}
          action={
            <Link to="/generate">
              <Button>{t('common.generateSynthetic')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('evaluation.title')}
        description={t('evaluation.subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="fb-input px-3 py-2 text-sm"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.job_name} ({formatAlgorithm(j.algorithm)})
                </option>
              ))}
            </select>
            <Button variant="secondary" size="sm" loading={running} onClick={handleRunEval}>
              <Play className="h-3.5 w-3.5" /> {t('evaluation.runBtn')}
            </Button>
            {selectedJob && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => reportsApi.downloadJson(selectedJob.id, selectedJob.job_name)}
                >
                  <FileJson className="h-3.5 w-3.5" /> {t('common.exportJson')}
                </Button>
                <Button
                  size="sm"
                  onClick={() => reportsApi.downloadPdf(selectedJob.id, selectedJob.job_name)}
                >
                  <FileText className="h-3.5 w-3.5" /> {t('common.exportPdf')}
                </Button>
              </>
            )}
          </div>
        }
      />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {!evaluation ? (
        <EmptyState
          icon={BarChart3}
          title={t('evaluation.notComputedTitle')}
          description={t('evaluation.notComputedDesc')}
          action={
            <Button loading={running} onClick={handleRunEval}>
              <Play className="h-4 w-4" /> {t('evaluation.runBtn')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t('evaluation.overallSummary')}
              value={`${evaluation.overall_quality_score.toFixed(1)}%`}
              sublabel={t('evaluation.overallSub')}
              icon={BarChart3}
            />
            <StatCard
              label={t('evaluation.statisticalScore')}
              value={`${evaluation.statistical_score.toFixed(1)}%`}
              sublabel={`KS: ${evaluation.statistical_details.mean_ks_statistic ?? '—'} · JS: ${evaluation.statistical_details.mean_js_divergence ?? '—'}`}
              icon={BarChart3}
            />
            <StatCard
              label={t('evaluation.correlationScore')}
              value={
                evaluation.statistical_details.correlation_similarity_score !== null &&
                evaluation.statistical_details.correlation_similarity_score !== undefined
                  ? `${evaluation.statistical_details.correlation_similarity_score.toFixed(1)}%`
                  : 'N/A'
              }
              sublabel={t('evaluation.correlationSub')}
              icon={BarChart3}
            />
            <StatCard
              label={t('evaluation.mlUtilityScore')}
              value={
                evaluation.ml_utility_score !== null && evaluation.ml_utility_score !== undefined
                  ? `${evaluation.ml_utility_score.toFixed(1)}%`
                  : 'N/A'
              }
              sublabel={evaluation.task_type ? `${evaluation.task_type} · ${evaluation.target_column}` : t('common.unavailable')}
              icon={BarChart3}
            />
          </div>

          <p className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F5] px-4 py-3 text-xs leading-relaxed text-[#606875]">
            <strong className="text-[#17243A]">{t('evaluation.transparencyNoteTitle')}</strong>{' '}
            {t('evaluation.transparencyNote')}
          </p>

          {/* Distribution Comparison */}
          {evaluation.statistical_details.distribution_comparisons?.length > 0 && (
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#17243A]">{t('evaluation.distComparisonTitle')}</h3>
                <select
                  value={selectedDistCol}
                  onChange={(e) => setSelectedDistCol(e.target.value)}
                  className="fb-input px-3 py-1.5 text-xs"
                >
                  {evaluation.statistical_details.distribution_comparisons.map((d) => (
                    <option key={d.column} value={d.column}>
                      {d.column} ({d.kind})
                    </option>
                  ))}
                </select>
              </div>
              {activeDist && (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={activeDist.bins}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
                    <XAxis dataKey="label" stroke="#898B8D" fontSize={10} tickLine={false} />
                    <YAxis stroke="#898B8D" fontSize={10} unit="%" tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="real_pct" name={t('evaluation.realSeries')} fill="#17243A" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="synth_pct" name={t('evaluation.synthSeries')} fill="#9A8F79" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card>
          )}

          {/* Correlation Heatmaps */}
          {evaluation.statistical_details.correlation_comparison?.columns?.length >= 2 && (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <Card className="p-4">
                <CorrelationHeatmap
                  title={t('evaluation.corrReal')}
                  columns={evaluation.statistical_details.correlation_comparison.columns}
                  matrix={evaluation.statistical_details.correlation_comparison.real_matrix}
                />
              </Card>
              <Card className="p-4">
                <CorrelationHeatmap
                  title={t('evaluation.corrSynth')}
                  columns={evaluation.statistical_details.correlation_comparison.columns}
                  matrix={evaluation.statistical_details.correlation_comparison.synth_matrix}
                />
              </Card>
              <Card className="p-4">
                <CorrelationHeatmap
                  title={t('evaluation.corrDiff')}
                  columns={evaluation.statistical_details.correlation_comparison.columns}
                  matrix={evaluation.statistical_details.correlation_comparison.diff_matrix}
                  mode="diff"
                />
              </Card>
            </div>
          )}

          {/* TSTR Evaluation */}
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#17243A]">{t('evaluation.tstrTitle')}</h3>
                {evaluation.ml_utility_details?.available && (
                  <p className="mt-1 text-xs text-[#606875]">
                    {t('evaluation.tstrHoldout', { rows: evaluation.ml_utility_details.real_test_rows ?? 0 })}
                  </p>
                )}
              </div>
              {evaluation.ml_utility_details?.available && (
                <Badge tone="navy">
                  {evaluation.ml_utility_details.task_type} · {evaluation.ml_utility_details.target_column}
                </Badge>
              )}
            </div>

            {!evaluation.ml_utility_details?.available ? (
              <p className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F5] p-4 text-xs text-[#606875]">
                {evaluation.ml_utility_details?.reason || t('evaluation.tstrUnavailable')}
              </p>
            ) : (
              <div className="space-y-5">
                <div className="overflow-x-auto">
                  {evaluation.ml_utility_details.task_type === 'classification' ? (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E5E1D8] text-[#606875]">
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.colModel')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.realAcc')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.synthAcc')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.realF1')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.synthF1')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.realAuc')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.synthAuc')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.retention')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0EDE4]">
                        {evaluation.ml_utility_details.models?.map((m) => (
                          <tr key={m.model}>
                            <td className="px-3 py-2.5 font-semibold text-[#17243A]">{m.model}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#17243A]">{m.real.accuracy?.toFixed(3)}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#606875]">{m.synthetic.accuracy?.toFixed(3)}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#17243A]">{m.real.f1_score?.toFixed(3)}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#606875]">{m.synthetic.f1_score?.toFixed(3)}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#17243A]">
                              {m.real.roc_auc !== null && m.real.roc_auc !== undefined ? m.real.roc_auc.toFixed(3) : '—'}
                            </td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#606875]">
                              {m.synthetic.roc_auc !== null && m.synthetic.roc_auc !== undefined ? m.synthetic.roc_auc.toFixed(3) : '—'}
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge tone={m.utility_retention_pct >= 80 ? 'emerald' : 'amber'}>
                                {m.utility_retention_pct.toFixed(1)}%
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E5E1D8] text-[#606875]">
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.colModel')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.realRmse')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.synthRmse')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.realMae')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.synthMae')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.realR2')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.synthR2')}</th>
                          <th className="px-3 py-2.5 font-medium">{t('evaluation.retention')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0EDE4]">
                        {evaluation.ml_utility_details.models?.map((m) => (
                          <tr key={m.model}>
                            <td className="px-3 py-2.5 font-semibold text-[#17243A]">{m.model}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#17243A]">{m.real.rmse?.toLocaleString()}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#606875]">{m.synthetic.rmse?.toLocaleString()}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#17243A]">{m.real.mae?.toLocaleString()}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#606875]">{m.synthetic.mae?.toLocaleString()}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#17243A]">{m.real.r2?.toFixed(3)}</td>
                            <td className="font-tabular px-3 py-2.5 font-mono text-[#606875]">{m.synthetic.r2?.toFixed(3)}</td>
                            <td className="px-3 py-2.5">
                              <Badge tone={m.utility_retention_pct >= 80 ? 'emerald' : 'amber'}>
                                {m.utility_retention_pct.toFixed(1)}%
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <ResponsiveContainer width="100%" height={220}>
                  <BarChart
                    data={evaluation.ml_utility_details.models?.map((m) => ({
                      model: m.model,
                      real:
                        evaluation.ml_utility_details?.task_type === 'classification'
                          ? m.real.f1_score
                          : m.real.r2,
                      synthetic:
                        evaluation.ml_utility_details?.task_type === 'classification'
                          ? m.synthetic.f1_score
                          : m.synthetic.r2,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
                    <XAxis dataKey="model" stroke="#898B8D" fontSize={11} tickLine={false} />
                    <YAxis stroke="#898B8D" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="real"
                      name={
                        evaluation.ml_utility_details.task_type === 'classification'
                          ? t('evaluation.realTrainedF1')
                          : t('evaluation.realTrainedR2')
                      }
                      fill="#17243A"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="synthetic"
                      name={
                        evaluation.ml_utility_details.task_type === 'classification'
                          ? t('evaluation.synthTrainedF1')
                          : t('evaluation.synthTrainedR2')
                      }
                      fill="#9A8F79"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* Numerical Metrics Table */}
          {evaluation.statistical_details.numerical_metrics.length > 0 && (
            <Card className="overflow-hidden">
              <div className="border-b border-[#E5E1D8] bg-[#FAF9F5] px-5 py-3">
                <h3 className="text-sm font-semibold text-[#17243A]">{t('evaluation.numMetricsTitle')}</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E1D8] text-[#606875]">
                      <th className="px-4 py-2.5 font-medium">{t('profiling.colName')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colSimilarity')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colKs')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colJs')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colRealMean')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colSynthMean')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colRealStd')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colSynthStd')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE4]">
                    {evaluation.statistical_details.numerical_metrics.map((m) => (
                      <tr key={m.column}>
                        <td className="px-4 py-2 font-mono font-medium text-[#17243A]">{m.column}</td>
                        <td className="px-3 py-2">
                          <Badge tone={m.similarity_score >= 85 ? 'emerald' : m.similarity_score >= 65 ? 'amber' : 'rose'}>
                            {m.similarity_score.toFixed(1)}%
                          </Badge>
                        </td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#263650]">{m.ks_statistic.toFixed(4)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#263650]">{m.js_divergence.toFixed(4)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#606875]">{m.real_mean.toFixed(2)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#606875]">{m.synth_mean.toFixed(2)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#606875]">{m.real_std.toFixed(2)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#606875]">{m.synth_std.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Categorical Metrics Table */}
          {evaluation.statistical_details.categorical_metrics.length > 0 && (
            <Card className="overflow-hidden">
              <div className="border-b border-[#E5E1D8] bg-[#FAF9F5] px-5 py-3">
                <h3 className="text-sm font-semibold text-[#17243A]">{t('evaluation.catMetricsTitle')}</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E1D8] text-[#606875]">
                      <th className="px-4 py-2.5 font-medium">{t('profiling.colName')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colSimilarity')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colTvd')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colJs')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colRealUnique')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colSynthUnique')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('evaluation.colCoverage')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE4]">
                    {evaluation.statistical_details.categorical_metrics.map((m) => (
                      <tr key={m.column}>
                        <td className="px-4 py-2 font-mono font-medium text-[#17243A]">{m.column}</td>
                        <td className="px-3 py-2">
                          <Badge tone={m.similarity_score >= 85 ? 'emerald' : m.similarity_score >= 65 ? 'amber' : 'rose'}>
                            {m.similarity_score.toFixed(1)}%
                          </Badge>
                        </td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#263650]">{m.tvd.toFixed(4)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#263650]">{m.js_divergence.toFixed(4)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#606875]">{m.real_unique}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#606875]">{m.synth_unique}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#263650]">{m.category_coverage_pct.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
