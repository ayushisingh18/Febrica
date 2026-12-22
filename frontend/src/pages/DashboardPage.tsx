import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Database,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { dashboardApi, datasetsApi } from '../services/api';
import type { DashboardSummary, Dataset } from '../types';
import { useTranslation } from '../i18n';
import { extractApiError, formatDate, formatNumber } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatCard,
} from '../components/ui';

const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E5E1D8',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#17243A',
};

export function DashboardPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [recentDatasets, setRecentDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [summary, ds] = await Promise.all([dashboardApi.summary(), datasetsApi.list()]);
        setData(summary);
        setRecentDatasets(ds.slice(0, 5));
      } catch (err) {
        setError(extractApiError(err, t('dashboard.loadError')));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <LoadingState label={t('common.loading')} />;

  const privacyReportsCount = data
    ? data.recent_reports.filter((r) => r.privacy_risk_level !== null).length
    : 0;

  return (
    <div className="space-y-7">
      {/* Editorial Hero Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#898B8D]">
            {t('brand.tagline')}
          </p>
          <h1 className="mt-1.5 text-[28px] font-semibold tracking-tight text-[#17243A]">
            {t('dashboard.welcome')}
          </h1>
          <p className="mt-1 text-sm text-[#606875]">{t('dashboard.subtitle')}</p>
        </div>
        <Link to="/datasets">
          <Button size="md">
            <Upload className="h-4 w-4" /> {t('common.uploadDataset')}
          </Button>
        </Link>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {data && (
        <>
          {/* 4 Core KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t('dashboard.totalDatasets')}
              value={formatNumber(data.total_datasets)}
              sublabel={t('dashboard.totalDatasetsSub', { count: data.total_datasets })}
              icon={Database}
            />
            <StatCard
              label={t('dashboard.syntheticGenerated')}
              value={formatNumber(data.completed_jobs)}
              sublabel={t('dashboard.syntheticGeneratedSub', {
                rows: formatNumber(data.total_synthetic_records),
              })}
              icon={Sparkles}
            />
            <StatCard
              label={t('dashboard.evaluationJobs')}
              value={formatNumber(data.total_generation_jobs)}
              sublabel={t('dashboard.evaluationJobsSub', {
                completed: data.completed_jobs,
                active: data.active_jobs,
                failed: data.failed_jobs,
              })}
              icon={BarChart3}
            />
            <StatCard
              label={t('dashboard.privacyReports')}
              value={formatNumber(privacyReportsCount)}
              sublabel={t('dashboard.privacyReportsSub', {
                score:
                  data.average_quality_score !== null
                    ? `${data.average_quality_score.toFixed(1)}%`
                    : t('dashboard.avgQualityUnavailable'),
              })}
              icon={ShieldCheck}
            />
          </div>

          {/* Quick Actions */}
          <div>
            <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#898B8D]">
              {t('dashboard.quickActions')}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  to: '/datasets',
                  icon: Upload,
                  label: t('common.uploadDataset'),
                  desc: t('dashboard.quickUploadDesc'),
                },
                {
                  to: '/profiling',
                  icon: Activity,
                  label: t('common.profileDataset'),
                  desc: t('dashboard.quickProfileDesc'),
                },
                {
                  to: '/generate',
                  icon: Sparkles,
                  label: t('common.generateSynthetic'),
                  desc: t('dashboard.quickGenerateDesc'),
                },
                {
                  to: '/evaluation',
                  icon: BarChart3,
                  label: t('common.evaluateResults'),
                  desc: t('dashboard.quickEvaluateDesc'),
                },
              ].map(({ to, icon: Icon, label, desc }) => (
                <Link
                  key={to}
                  to={to}
                  className="fb-card group flex items-start gap-3.5 p-4 transition-colors hover:border-[#17243A]/40 hover:bg-[#FCFBF8]"
                >
                  <div className="rounded-md border border-[#E5E1D8] bg-[#F7F5EF] p-2 text-[#17243A] transition-colors group-hover:bg-[#17243A] group-hover:text-[#F7F5EF]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#17243A]">{label}</p>
                    <p className="mt-0.5 text-xs leading-snug text-[#606875]">{desc}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {data.total_datasets === 0 && data.total_generation_jobs === 0 ? (
            <EmptyState
              icon={Database}
              title={t('dashboard.emptyTitle')}
              description={t('dashboard.emptyDescription')}
              action={
                <Link to="/datasets">
                  <Button>
                    {t('dashboard.goToDatasets')} <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              }
            />
          ) : (
            <>
              {/* Recent Datasets & Recent Activity */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <Card className="p-5 xl:col-span-7">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#17243A]">{t('dashboard.recentDatasets')}</h3>
                    <Link to="/datasets" className="text-xs font-medium text-[#263650] hover:text-[#17243A]">
                      {t('common.viewAll')} →
                    </Link>
                  </div>
                  {recentDatasets.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#898B8D]">{t('dashboard.noRecentDatasets')}</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#E5E1D8] text-[#898B8D]">
                            <th className="pb-2.5 font-medium">{t('dashboard.tableName')}</th>
                            <th className="pb-2.5 font-medium">{t('dashboard.tableRows')}</th>
                            <th className="pb-2.5 font-medium">{t('dashboard.tableUploaded')}</th>
                            <th className="pb-2.5 text-right font-medium">{t('dashboard.tableStatus')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0EDE4]">
                          {recentDatasets.map((d) => (
                            <tr key={d.id} className="hover:bg-[#FAF9F5]">
                              <td className="py-2.5 pr-3">
                                <Link
                                  to={`/profiling?dataset=${d.id}`}
                                  className="font-medium text-[#17243A] hover:underline"
                                >
                                  {d.name}
                                </Link>
                              </td>
                              <td className="font-tabular py-2.5 pr-3 font-mono text-[#263650]">
                                {formatNumber(d.row_count)}
                              </td>
                              <td className="py-2.5 pr-3 text-[#606875]">{formatDate(d.created_at)}</td>
                              <td className="py-2.5 text-right">
                                <Badge tone={d.has_profile ? 'emerald' : 'neutral'}>
                                  {d.has_profile ? t('dashboard.profiledYes') : t('dashboard.profiledPending')}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>

                <Card className="p-5 xl:col-span-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#17243A]">{t('dashboard.recentActivity')}</h3>
                    <Link to="/history" className="text-xs font-medium text-[#263650] hover:text-[#17243A]">
                      {t('common.viewAll')} →
                    </Link>
                  </div>
                  {data.recent_activities.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#898B8D]">{t('nav.noNotifications')}</p>
                  ) : (
                    <ul className="divide-y divide-[#F0EDE4]">
                      {data.recent_activities.slice(0, 6).map((a) => (
                        <li key={a.id} className="flex items-start justify-between gap-3 py-2.5">
                          <p className="text-xs leading-relaxed text-[#263650]">{a.description}</p>
                          <span className="shrink-0 text-[11px] text-[#898B8D]">{formatDate(a.created_at)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>

              {/* Clean, Restrained Dataset Overview Charts */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <Card className="p-5">
                  <h3 className="text-sm font-semibold text-[#17243A]">{t('dashboard.datasetOverview')}</h3>
                  <p className="mb-4 text-xs text-[#898B8D]">{t('dashboard.datasetOverviewRows')}</p>
                  {data.dataset_distribution.length === 0 ? (
                    <div className="flex h-52 items-center justify-center text-xs text-[#898B8D]">
                      {t('dashboard.noRecentDatasets')}
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={data.dataset_distribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
                        <XAxis dataKey="name" stroke="#898B8D" fontSize={11} tickLine={false} />
                        <YAxis stroke="#898B8D" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="rows" name={t('common.rows')} fill="#17243A" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </Card>

                <Card className="p-5">
                  <h3 className="text-sm font-semibold text-[#17243A]">{t('dashboard.algorithmUsage')}</h3>
                  <p className="mb-4 text-xs text-[#898B8D]">{t('dashboard.recordsOverTime')}</p>
                  {data.algorithm_usage.length === 0 ? (
                    <div className="flex h-52 items-center justify-center text-xs text-[#898B8D]">
                      {t('dashboard.algorithmUsageEmpty')}
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={data.algorithm_usage} layout="vertical" margin={{ left: 12 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} stroke="#898B8D" fontSize={11} tickLine={false} />
                        <YAxis type="category" dataKey="algorithm" width={115} stroke="#263650" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="count" name={t('dashboard.evaluationJobs')} fill="#263650" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </Card>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
