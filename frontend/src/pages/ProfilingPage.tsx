import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertTriangle, RefreshCw } from 'lucide-react';
import { datasetsApi, profilingApi } from '../services/api';
import { useTranslation } from '../i18n';
import type { Dataset, ProfileData } from '../types';
import { extractApiError, formatBytes, formatNumber } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
} from '../components/ui';
import { CorrelationHeatmap } from '../charts/HeatmapChart';

const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E5E1D8',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#17243A',
};

export function ProfilingPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedId, setSelectedId] = useState<string>(searchParams.get('dataset') || '');
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [profiling, setProfiling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const list = await datasetsApi.list();
        setDatasets(list);
        const paramId = searchParams.get('dataset');
        const initial = paramId && list.some((d) => d.id === paramId) ? paramId : list[0]?.id || '';
        setSelectedId(initial);
      } catch (err) {
        setError(extractApiError(err, t('datasets.loadError')));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setSearchParams({ dataset: selectedId }, { replace: true });
    (async () => {
      setProfiling(true);
      setError(null);
      try {
        const res = await profilingApi.get(selectedId);
        setProfile(res.profile);
      } catch (err) {
        setError(extractApiError(err, t('profiling.loadError')));
      } finally {
        setProfiling(false);
      }
    })();
  }, [selectedId]);

  const recompute = async () => {
    if (!selectedId) return;
    setProfiling(true);
    setError(null);
    try {
      const res = await profilingApi.run(selectedId);
      setProfile(res.profile);
    } catch (err) {
      setError(extractApiError(err, t('profiling.refreshError')));
    } finally {
      setProfiling(false);
    }
  };

  if (loading) return <LoadingState />;

  if (datasets.length === 0) {
    return (
      <div>
        <PageHeader title={t('profiling.title')} description={t('profiling.subtitle')} />
        <EmptyState
          icon={Activity}
          title={t('profiling.emptyTitle')}
          description={t('profiling.emptyDescription')}
          action={
            <Link to="/datasets">
              <Button>{t('common.uploadDataset')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('profiling.title')}
        description={t('profiling.subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="fb-input px-3 py-2 text-sm"
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.row_count.toLocaleString()} {t('common.rows')})
                </option>
              ))}
            </select>
            <Button variant="secondary" size="sm" loading={profiling} onClick={recompute}>
              <RefreshCw className="h-3.5 w-3.5" /> {t('common.refresh')}
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {profiling || !profile ? (
        <LoadingState label={t('profiling.loading')} />
      ) : (
        <div className="space-y-6">
          {/* General Metrics Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: t('profiling.statRows'), value: formatNumber(profile.general.total_rows) },
              { label: t('profiling.statCols'), value: formatNumber(profile.general.total_columns) },
              {
                label: t('profiling.statMissing'),
                value: `${profile.general.missing_values} (${profile.general.missing_pct}%)`,
              },
              {
                label: t('profiling.statDuplicates'),
                value: `${profile.general.duplicate_rows} (${profile.general.duplicate_pct}%)`,
              },
              { label: t('profiling.statMemory'), value: formatBytes(profile.general.memory_bytes) },
              { label: t('profiling.statUnique'), value: formatNumber(profile.general.total_unique_values) },
            ].map((s) => (
              <Card key={s.label} className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#898B8D]">{s.label}</p>
                <p className="font-tabular mt-1.5 font-mono text-sm font-semibold text-[#17243A]">{s.value}</p>
              </Card>
            ))}
          </div>

          {/* Class Imbalance Alert */}
          {profile.class_imbalance.some((c) => c.is_imbalanced) && (
            <div className="rounded-lg border border-[#ECD6AF] bg-[#FDF6E9] p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9A6314]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#7A4E0F]">{t('profiling.imbalanceTitle')}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#7A4E0F]/90">{t('profiling.imbalanceDesc')}</p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {profile.class_imbalance
                      .filter((c) => c.is_imbalanced)
                      .map((c) => (
                        <Badge key={c.column} tone="amber">
                          {c.column}: {c.imbalance_ratio}:1 ({c.minority_class} = {c.minority_count})
                        </Badge>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Column Schema Table */}
          <Card className="overflow-hidden">
            <div className="border-b border-[#E5E1D8] bg-[#FAF9F5] px-5 py-3">
              <h3 className="text-sm font-semibold text-[#17243A]">{t('profiling.schemaTitle')}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E1D8] text-[#606875]">
                    <th className="px-4 py-2.5 font-medium">{t('profiling.colName')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('profiling.colKind')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('profiling.colType')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('profiling.colUnique')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('profiling.colMissing')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE4]">
                  {profile.columns.map((c) => (
                    <tr key={c.name} className="hover:bg-[#FAF9F5]">
                      <td className="px-4 py-2 font-mono font-medium text-[#17243A]">{c.name}</td>
                      <td className="px-4 py-2">
                        <Badge tone={c.kind === 'numerical' ? 'navy' : 'neutral'}>
                          {c.kind === 'numerical' ? t('profiling.numericalKind') : t('profiling.categoricalKind')}
                        </Badge>
                      </td>
                      <td className="px-4 py-2 font-mono text-[#606875]">{c.dtype}</td>
                      <td className="font-tabular px-4 py-2 font-mono text-[#263650]">
                        {c.unique_count.toLocaleString()} ({c.unique_pct}%)
                      </td>
                      <td className="font-tabular px-4 py-2 font-mono text-[#263650]">
                        {c.missing_count.toLocaleString()} ({c.missing_pct}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Numerical Feature Stats */}
          {profile.numerical.length > 0 && (
            <Card className="overflow-hidden">
              <div className="border-b border-[#E5E1D8] bg-[#FAF9F5] px-5 py-3">
                <h3 className="text-sm font-semibold text-[#17243A]">{t('profiling.numericalStatsTitle')}</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E1D8] text-[#606875]">
                      <th className="px-4 py-2.5 font-medium">{t('profiling.colName')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('profiling.mean')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('profiling.median')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('profiling.std')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('profiling.min')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('profiling.quartiles')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('profiling.max')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('profiling.skew')}</th>
                      <th className="px-3 py-2.5 font-medium">{t('profiling.outliers')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE4]">
                    {profile.numerical.map((n) => (
                      <tr key={n.column} className="hover:bg-[#FAF9F5]">
                        <td className="px-4 py-2 font-mono font-medium text-[#17243A]">{n.column}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#263650]">{n.mean.toFixed(2)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#263650]">{n.median.toFixed(2)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#263650]">{n.std.toFixed(2)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#606875]">{n.min.toFixed(2)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#606875]">
                          {n.q25.toFixed(1)} / {n.q75.toFixed(1)}
                        </td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#606875]">{n.max.toFixed(2)}</td>
                        <td className="font-tabular px-3 py-2 font-mono text-[#263650]">{n.skewness.toFixed(2)}</td>
                        <td className="px-3 py-2">
                          <Badge tone={n.outlier_pct > 5 ? 'amber' : 'neutral'}>
                            {n.outlier_count} ({n.outlier_pct}%)
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Numerical Distributions */}
          {profile.numerical.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {profile.numerical.slice(0, 6).map((n) => (
                <Card key={n.column} className="p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="font-mono text-xs font-semibold text-[#17243A]">{n.column}</h4>
                    <span className="text-[11px] text-[#898B8D]">
                      {t('profiling.skew')}: {n.skewness.toFixed(2)}
                    </span>
                  </div>
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart data={n.histogram}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
                      <XAxis dataKey="bin" stroke="#898B8D" fontSize={10} interval="preserveStartEnd" tickLine={false} />
                      <YAxis stroke="#898B8D" fontSize={10} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="count" name="Count" fill="#17243A" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              ))}
            </div>
          )}

          {/* Categorical Distributions */}
          {profile.categorical.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {profile.categorical.slice(0, 6).map((cat) => (
                <Card key={cat.column} className="p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="truncate font-mono text-xs font-semibold text-[#17243A]">{cat.column}</h4>
                      <p className="text-[11px] text-[#898B8D]">
                        {cat.unique_count} unique ·{' '}
                        {t('profiling.topValue', { val: cat.most_common || '—', pct: cat.most_common_pct })}
                      </p>
                    </div>
                    {cat.rare_count > 0 && (
                      <Badge tone="amber">{t('profiling.rareBadge', { count: cat.rare_count })}</Badge>
                    )}
                  </div>
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart data={cat.frequencies.slice(0, 8)} layout="vertical" margin={{ left: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" horizontal={false} />
                      <XAxis type="number" stroke="#898B8D" fontSize={10} tickLine={false} />
                      <YAxis type="category" dataKey="value" width={92} stroke="#263650" fontSize={10} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="count" name="Count" fill="#263650" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              ))}
            </div>
          )}

          {/* Correlation Matrix */}
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-semibold text-[#17243A]">{t('profiling.correlationTitle')}</h3>
            <CorrelationHeatmap columns={profile.correlation.columns} matrix={profile.correlation.matrix} />
            {profile.correlation.top_pairs.length > 0 && (
              <div className="mt-5 border-t border-[#E5E1D8] pt-4">
                <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#898B8D]">
                  {t('profiling.strongestPairs')}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {profile.correlation.top_pairs.slice(0, 6).map((p) => (
                    <Badge key={`${p.feature_a}-${p.feature_b}`} tone={Math.abs(p.correlation) > 0.6 ? 'navy' : 'neutral'}>
                      {p.feature_a} × {p.feature_b}: {p.correlation.toFixed(3)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
