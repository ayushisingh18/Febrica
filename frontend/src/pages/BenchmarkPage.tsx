import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
import { GitCompare, Play } from 'lucide-react';
import { benchmarkApi, datasetsApi } from '../services/api';
import { useTranslation } from '../i18n';
import type { BenchmarkResult, Dataset } from '../types';
import { extractApiError, formatAlgorithm, formatDuration } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  RiskBadge,
  StatusBadge,
} from '../components/ui';

const BENCH_ALGOS = [
  { key: 'gaussian_copula', label: 'Gaussian Copula' },
  { key: 'ctgan', label: 'CTGAN' },
  { key: 'tvae', label: 'TVAE' },
];

const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E5E1D8',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#17243A',
};

export function BenchmarkPage() {
  const { t } = useTranslation();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [benchmarks, setBenchmarks] = useState<BenchmarkResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [datasetId, setDatasetId] = useState('');
  const [name, setName] = useState('');
  const [selectedAlgos, setSelectedAlgos] = useState<string[]>(['gaussian_copula', 'ctgan', 'tvae']);
  const [numRows, setNumRows] = useState(500);
  const [epochs, setEpochs] = useState(35);

  useEffect(() => {
    (async () => {
      try {
        const [ds, bs] = await Promise.all([datasetsApi.list(), benchmarkApi.list()]);
        setDatasets(ds);
        setBenchmarks(bs);
        if (ds[0]) {
          setDatasetId(ds[0].id);
          setName(`${ds[0].name} Benchmark`);
        }
      } catch (err) {
        setError(extractApiError(err, t('benchmark.loadError')));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    const hasActive = benchmarks.some((b) => b.status === 'queued' || b.status === 'running');
    if (!hasActive) return;
    const timer = window.setInterval(async () => {
      try {
        setBenchmarks(await benchmarkApi.list());
      } catch {
        // Ignore poll blip
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [benchmarks]);

  const toggleAlgo = (key: string) => {
    setSelectedAlgos((prev) => (prev.includes(key) ? prev.filter((a) => a !== key) : [...prev, key]));
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!datasetId) return;
    if (selectedAlgos.length < 2) {
      setError(t('benchmark.selectTwoError'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const b = await benchmarkApi.run({
        dataset_id: datasetId,
        name: name.trim() || 'Benchmark',
        algorithms: selectedAlgos,
        num_rows: numRows,
        epochs,
        random_seed: 42,
      });
      setBenchmarks((prev) => [b, ...prev]);
    } catch (err) {
      setError(extractApiError(err, t('benchmark.startError')));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState label={t('benchmark.loading')} />;

  if (datasets.length === 0) {
    return (
      <div>
        <PageHeader title={t('benchmark.title')} description={t('benchmark.subtitle')} />
        <EmptyState
          icon={GitCompare}
          title={t('benchmark.emptyDatasetsTitle')}
          description={t('benchmark.emptyDatasetsDesc')}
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
      <PageHeader title={t('benchmark.title')} description={t('benchmark.subtitle')} />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <Card className="mb-6 p-5">
        <form onSubmit={handleRun} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-[#263650]">{t('common.dataset')}</label>
            <select
              value={datasetId}
              onChange={(e) => {
                setDatasetId(e.target.value);
                const d = datasets.find((x) => x.id === e.target.value);
                if (d) setName(`${d.name} Benchmark`);
              }}
              className="fb-input w-full px-3 py-2 text-sm"
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-[#263650]">{t('benchmark.benchmarkName')}</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="fb-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[#263650]">{t('benchmark.rowsPerModel')}</label>
            <input
              type="number"
              min={50}
              max={50000}
              value={numRows}
              onChange={(e) => setNumRows(Number(e.target.value))}
              className="fb-input font-tabular w-full px-3 py-2 font-mono text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[#263650]">{t('benchmark.nnEpochs')}</label>
            <input
              type="number"
              min={5}
              max={300}
              value={epochs}
              onChange={(e) => setEpochs(Number(e.target.value))}
              className="fb-input font-tabular w-full px-3 py-2 font-mono text-sm"
            />
          </div>
          <div className="flex items-end md:col-span-2">
            <Button type="submit" loading={submitting} className="w-full py-2">
              <Play className="h-3.5 w-3.5" /> {t('benchmark.runBtn')}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 md:col-span-12">
            <span className="text-xs font-medium text-[#606875]">{t('benchmark.algorithmsLabel')}</span>
            {BENCH_ALGOS.map((a) => {
              const active = selectedAlgos.includes(a.key);
              return (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => toggleAlgo(a.key)}
                  className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#17243A] bg-[#17243A] text-[#F7F5EF]'
                      : 'border-[#E5E1D8] bg-[#FAF9F5] text-[#606875]'
                  }`}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
        </form>
      </Card>

      {benchmarks.length === 0 ? (
        <EmptyState
          icon={GitCompare}
          title={t('benchmark.emptyTitle')}
          description={t('benchmark.emptyDescription')}
        />
      ) : (
        <div className="space-y-6">
          {benchmarks.map((b) => {
            const chartData = b.results
              .filter((r) => r.status === 'completed')
              .map((r) => ({
                algorithm: formatAlgorithm(r.algorithm),
                statistical: r.statistical_score ?? 0,
                ml_utility: r.ml_utility_score ?? 0,
                privacy_risk: r.privacy_risk_score ?? 0,
                total_time: r.total_time_sec ?? 0,
              }));

            return (
              <Card key={b.id} className="p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#17243A]">{b.name}</h3>
                    <p className="text-xs text-[#606875]">
                      {b.dataset_name} · {b.num_rows.toLocaleString()} {t('common.rows')}
                      {b.execution_time_sec ? ` · ${formatDuration(b.execution_time_sec)}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                {b.results.length > 0 && (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#E5E1D8] text-[#606875]">
                            <th className="px-3 py-2 font-medium">{t('common.algorithm')}</th>
                            <th className="px-3 py-2 font-medium">{t('benchmark.trainTime')}</th>
                            <th className="px-3 py-2 font-medium">{t('benchmark.genTime')}</th>
                            <th className="px-3 py-2 font-medium">{t('benchmark.statSim')}</th>
                            <th className="px-3 py-2 font-medium">{t('benchmark.mlUtility')}</th>
                            <th className="px-3 py-2 font-medium">{t('benchmark.overallQuality')}</th>
                            <th className="px-3 py-2 font-medium">{t('benchmark.privacyRisk')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0EDE4]">
                          {b.results.map((r) => (
                            <tr key={r.algorithm}>
                              <td className="px-3 py-2.5 font-semibold text-[#17243A]">
                                {formatAlgorithm(r.algorithm)}
                              </td>
                              {r.status === 'failed' ? (
                                <td colSpan={6} className="px-3 py-2.5 text-[#9B2C2C]">
                                  {t('common.failed')}: {r.error}
                                </td>
                              ) : (
                                <>
                                  <td className="font-tabular px-3 py-2.5 font-mono text-[#263650]">
                                    {formatDuration(r.training_time_sec)}
                                  </td>
                                  <td className="font-tabular px-3 py-2.5 font-mono text-[#263650]">
                                    {formatDuration(r.generation_time_sec)}
                                  </td>
                                  <td className="font-tabular px-3 py-2.5 font-mono text-[#17243A]">
                                    {r.statistical_score?.toFixed(1)}%
                                  </td>
                                  <td className="font-tabular px-3 py-2.5 font-mono text-[#606875]">
                                    {r.ml_utility_score !== null && r.ml_utility_score !== undefined
                                      ? `${r.ml_utility_score.toFixed(1)}%`
                                      : 'N/A'}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <Badge tone="emerald">{r.overall_quality_score?.toFixed(1)}%</Badge>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <RiskBadge level={r.privacy_risk_level} />
                                  </td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {chartData.length > 0 && (
                      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <div>
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#898B8D]">
                            {t('benchmark.scoresChart')}
                          </p>
                          <ResponsiveContainer width="100%" height={220}>
                            <BarChart data={chartData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
                              <XAxis dataKey="algorithm" stroke="#898B8D" fontSize={11} tickLine={false} />
                              <YAxis domain={[0, 100]} stroke="#898B8D" fontSize={11} tickLine={false} axisLine={false} />
                              <Tooltip contentStyle={tooltipStyle} />
                              <Legend wrapperStyle={{ fontSize: '11px' }} />
                              <Bar dataKey="statistical" name={t('benchmark.statSim')} fill="#17243A" radius={[3, 3, 0, 0]} />
                              <Bar dataKey="ml_utility" name={t('benchmark.mlUtility')} fill="#5C6B82" radius={[3, 3, 0, 0]} />
                              <Bar dataKey="privacy_risk" name={t('benchmark.privacyRisk')} fill="#9A6314" radius={[3, 3, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                        <div>
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#898B8D]">
                            {t('benchmark.totalTimeChart')}
                          </p>
                          <ResponsiveContainer width="100%" height={220}>
                            <BarChart data={chartData}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
                              <XAxis dataKey="algorithm" stroke="#898B8D" fontSize={11} tickLine={false} />
                              <YAxis stroke="#898B8D" fontSize={11} unit="s" tickLine={false} axisLine={false} />
                              <Tooltip contentStyle={tooltipStyle} />
                              <Bar dataKey="total_time" name={t('benchmark.totalTimeChart')} fill="#1E6B4B" radius={[3, 3, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
