import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Download,
  FileJson,
  FileText,
  History,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { historyApi, reportsApi, syntheticApi } from '../services/api';
import { useTranslation } from '../i18n';
import type { HistoryItem } from '../types';
import {
  extractApiError,
  formatAlgorithm,
  formatDate,
  formatDuration,
  formatNumber,
} from '../utils/format';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  RiskBadge,
  StatusBadge,
} from '../components/ui';

export function HistoryPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [algoFilter, setAlgoFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(
        await historyApi.list({
          algorithm: algoFilter || undefined,
          status: statusFilter || undefined,
        })
      );
    } catch (err) {
      setError(extractApiError(err, t('history.loadError')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [algoFilter, statusFilter]);

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(t('history.deleteConfirm', { name }))) return;
    try {
      await syntheticApi.remove(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      setError(extractApiError(err, t('history.deleteError')));
    }
  };

  return (
    <div>
      <PageHeader
        title={t('history.title')}
        description={t('history.subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={algoFilter}
              onChange={(e) => setAlgoFilter(e.target.value)}
              className="fb-input px-3 py-1.5 text-xs"
            >
              <option value="">{t('common.allAlgorithms')}</option>
              <option value="gaussian_copula">Gaussian Copula</option>
              <option value="ctgan">CTGAN</option>
              <option value="tvae">TVAE</option>
              <option value="smote">SMOTE</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="fb-input px-3 py-1.5 text-xs"
            >
              <option value="">{t('common.allStatuses')}</option>
              <option value="completed">{t('common.completed')}</option>
              <option value="failed">{t('common.failed')}</option>
              <option value="training">{t('common.training')}</option>
              <option value="queued">{t('common.queued')}</option>
            </select>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {loading ? (
        <LoadingState label={t('history.loading')} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title={t('history.emptyTitle')}
          description={t('history.emptyDescription')}
          action={
            <Link to="/generate">
              <Button>{t('history.startNew')}</Button>
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E1D8] bg-[#FAF9F5] text-[#606875]">
                  <th className="px-4 py-3 font-medium">{t('history.colJob')}</th>
                  <th className="px-3 py-3 font-medium">{t('common.algorithm')}</th>
                  <th className="px-3 py-3 font-medium">{t('history.colRows')}</th>
                  <th className="px-3 py-3 font-medium">{t('common.status')}</th>
                  <th className="px-3 py-3 font-medium">{t('common.duration')}</th>
                  <th className="px-3 py-3 font-medium">{t('common.quality')}</th>
                  <th className="px-3 py-3 font-medium">{t('common.privacy')}</th>
                  <th className="px-3 py-3 font-medium">{t('common.created')}</th>
                  <th className="px-4 py-3 text-right font-medium">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE4]">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F5]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#17243A]">{item.job_name}</p>
                      <p className="text-[11px] text-[#898B8D]">{item.dataset_name}</p>
                    </td>
                    <td className="px-3 py-3 text-[#263650]">{formatAlgorithm(item.algorithm)}</td>
                    <td className="font-tabular px-3 py-3 font-mono text-[#263650]">
                      {formatNumber(item.generated_rows || item.requested_rows)}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="font-tabular px-3 py-3 font-mono text-[#606875]">
                      {formatDuration(item.execution_time_sec)}
                    </td>
                    <td className="font-tabular px-3 py-3 font-mono font-medium text-[#1E6B4B]">
                      {item.overall_quality_score !== null && item.overall_quality_score !== undefined
                        ? `${item.overall_quality_score.toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className="px-3 py-3">
                      <RiskBadge level={item.privacy_risk_level} />
                    </td>
                    <td className="px-3 py-3 text-[#606875] whitespace-nowrap">
                      {formatDate(item.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {item.status === 'completed' && (
                          <>
                            <Link
                              to={`/evaluation?job=${item.id}`}
                              title={t('nav.evaluation')}
                              className="rounded p-1.5 text-[#606875] hover:bg-[#F0EDE4] hover:text-[#17243A]"
                            >
                              <BarChart3 className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              to={`/privacy?job=${item.id}`}
                              title={t('nav.privacy')}
                              className="rounded p-1.5 text-[#606875] hover:bg-[#F0EDE4] hover:text-[#9A6314]"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                            </Link>
                            <button
                              onClick={() => syntheticApi.download(item.id, item.job_name)}
                              title={t('common.download')}
                              className="rounded p-1.5 text-[#606875] hover:bg-[#F0EDE4] hover:text-[#1E6B4B] cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => reportsApi.downloadJson(item.id, item.job_name)}
                              title={t('reports.downloadJson')}
                              className="rounded p-1.5 text-[#606875] hover:bg-[#F0EDE4] hover:text-[#17243A] cursor-pointer"
                            >
                              <FileJson className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => reportsApi.downloadPdf(item.id, item.job_name)}
                              title={t('reports.downloadPdf')}
                              className="rounded p-1.5 text-[#606875] hover:bg-[#F0EDE4] hover:text-[#17243A] cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleDelete(item.id, item.job_name)}
                          title={t('common.delete')}
                          className="rounded p-1.5 text-[#606875] hover:bg-[#FCEEEE] hover:text-[#9B2C2C] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
