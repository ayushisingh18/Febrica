import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  FileJson,
  FileText,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { historyApi, reportsApi } from '../services/api';
import { useTranslation } from '../i18n';
import type { HistoryItem } from '../types';
import { extractApiError, formatAlgorithm, formatDate } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  RiskBadge,
  StatCard,
} from '../components/ui';

export function ReportsPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const all = await historyApi.list({ status: 'completed' });
        setItems(all);
      } catch (err) {
        setError(extractApiError(err, t('reports.loadError')));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.job_name.toLowerCase().includes(q) ||
        i.dataset_name.toLowerCase().includes(q) ||
        formatAlgorithm(i.algorithm).toLowerCase().includes(q)
    );
  }, [items, query]);

  const avgQuality = useMemo(() => {
    const scores = items
      .map((i) => i.overall_quality_score)
      .filter((s): s is number => s !== null && s !== undefined);
    if (!scores.length) return null;
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  }, [items]);

  const lowRiskCount = useMemo(
    () => items.filter((i) => i.privacy_risk_level === 'low').length,
    [items]
  );

  if (loading) return <LoadingState label={t('reports.loading')} />;

  return (
    <div>
      <PageHeader title={t('reports.title')} description={t('reports.subtitle')} />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {items.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={t('reports.emptyTitle')}
          description={t('reports.emptyDescription')}
          action={
            <Link to="/generate">
              <Button>{t('reports.goToGenerate')}</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label={t('reports.summaryCardJobs')} value={items.length} icon={FileText} />
            <StatCard
              label={t('reports.summaryCardAvgQ')}
              value={avgQuality !== null ? `${avgQuality.toFixed(1)}%` : '—'}
              icon={BarChart3}
            />
            <StatCard label={t('reports.summaryCardLowRisk')} value={lowRiskCount} icon={ShieldCheck} />
          </div>

          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#898B8D]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('reports.searchPlaceholder')}
              className="fb-input w-full py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filtered.map((item) => (
              <Card key={item.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[#17243A]">{item.job_name}</h3>
                      <p className="mt-0.5 text-xs text-[#606875]">
                        {item.dataset_name} · {formatAlgorithm(item.algorithm)}
                      </p>
                    </div>
                    <RiskBadge level={item.privacy_risk_level} />
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Badge tone="navy">
                      {t('common.quality')}:{' '}
                      {item.overall_quality_score !== null && item.overall_quality_score !== undefined
                        ? `${item.overall_quality_score.toFixed(1)}%`
                        : '—'}
                    </Badge>
                    <Badge tone="neutral">
                      {t('evaluation.statisticalScore')}:{' '}
                      {item.statistical_score !== null && item.statistical_score !== undefined
                        ? `${item.statistical_score.toFixed(1)}%`
                        : '—'}
                    </Badge>
                    <Badge tone="neutral">
                      {item.generated_rows.toLocaleString()} {t('common.rows')}
                    </Badge>
                  </div>
                  <p className="mt-3 text-[11px] text-[#898B8D]">{formatDate(item.created_at)}</p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E5E1D8] pt-3.5">
                  <Button
                    size="sm"
                    onClick={() => reportsApi.downloadPdf(item.id, item.job_name)}
                  >
                    <FileText className="h-3.5 w-3.5" /> {t('reports.downloadPdf')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => reportsApi.downloadJson(item.id, item.job_name)}
                  >
                    <FileJson className="h-3.5 w-3.5" /> {t('reports.downloadJson')}
                  </Button>
                  <Link
                    to={`/evaluation?job=${item.id}`}
                    className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-[#263650] hover:text-[#17243A]"
                  >
                    <BarChart3 className="h-3.5 w-3.5" /> {t('reports.viewEvaluation')}
                  </Link>
                  <Link
                    to={`/privacy?job=${item.id}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#606875] hover:text-[#17243A]"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" /> {t('reports.viewPrivacy')}
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
