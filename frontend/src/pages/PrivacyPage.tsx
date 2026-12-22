import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Info, Play, ShieldAlert } from 'lucide-react';
import { privacyApi, syntheticApi } from '../services/api';
import { useTranslation } from '../i18n';
import type { GenerationJob, PrivacyReport } from '../types';
import { extractApiError, formatAlgorithm } from '../utils/format';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  InfoTooltip,
  LoadingState,
  PageHeader,
  RiskBadge,
  StatCard,
} from '../components/ui';

export function PrivacyPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState(searchParams.get('job') || '');
  const [report, setReport] = useState<PrivacyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const list = (await syntheticApi.listJobs()).filter((j) => j.status === 'completed');
        setJobs(list);
        const param = searchParams.get('job');
        const init = param && list.some((j) => j.id === param) ? param : list[0]?.id || '';
        setSelectedJobId(init);
      } catch (err) {
        setError(extractApiError(err, t('privacy.loadError')));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedJobId) return;
    setSearchParams({ job: selectedJobId }, { replace: true });
    (async () => {
      try {
        setReport(await privacyApi.get(selectedJobId));
      } catch {
        setReport(null);
      }
    })();
  }, [selectedJobId]);

  const runAnalysis = async () => {
    if (!selectedJobId) return;
    setRunning(true);
    setError(null);
    try {
      setReport(await privacyApi.analyze({ job_id: selectedJobId }));
    } catch (err) {
      setError(extractApiError(err, t('privacy.runError')));
    } finally {
      setRunning(false);
    }
  };

  if (loading) return <LoadingState label={t('privacy.loading')} />;

  if (jobs.length === 0) {
    return (
      <div>
        <PageHeader title={t('privacy.title')} description={t('privacy.subtitle')} />
        <EmptyState
          icon={ShieldAlert}
          title={t('privacy.emptyJobsTitle')}
          description={t('privacy.emptyJobsDesc')}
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
        title={t('privacy.title')}
        description={t('privacy.subtitle')}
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
            <Button variant="secondary" size="sm" loading={running} onClick={runAnalysis}>
              <Play className="h-3.5 w-3.5" /> {t('privacy.analyzeBtn')}
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {/* Prominent Honest Privacy Disclaimer */}
      <div className="mb-6 flex items-start gap-3 rounded-lg border border-[#ECD6AF] bg-[#FDF6E9] p-4 text-xs leading-relaxed text-[#7A4E0F]">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9A6314]" />
        <div>
          <strong className="font-semibold text-[#5C3B0C]">{t('privacy.disclaimerTitle')}</strong>{' '}
          {t('privacy.disclaimerBody')}
        </div>
      </div>

      {!report ? (
        <EmptyState
          icon={ShieldAlert}
          title={t('privacy.notComputedTitle')}
          description={t('privacy.notComputedDesc')}
          action={
            <Button loading={running} onClick={runAnalysis}>
              <Play className="h-4 w-4" /> {t('privacy.analyzeBtn')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#898B8D]">
                {t('privacy.overallRisk')}
              </p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="font-tabular font-mono text-2xl font-semibold text-[#17243A]">
                  {report.risk_score.toFixed(1)}
                  <span className="text-sm text-[#898B8D]">/100</span>
                </span>
                <RiskBadge level={report.overall_risk_level} />
              </div>
              <p className="mt-1.5 text-[11px] text-[#606875]">{t('privacy.overallRiskSub')}</p>
            </Card>
            <StatCard
              label={t('privacy.exactMatches')}
              value={`${report.exact_duplicate_count} (${report.exact_duplicate_rate}%)`}
              sublabel={t('privacy.exactMatchesSub')}
              icon={ShieldAlert}
            />
            <StatCard
              label={t('privacy.nearCopy')}
              value={`${report.metrics.memorization_nndr.near_copy_rate_pct}%`}
              sublabel={`NNDR (<0.5): ${report.metrics.memorization_nndr.low_nndr_rate_pct}%`}
              icon={ShieldAlert}
            />
            <StatCard
              label={t('privacy.miaAuc')}
              value={report.metrics.membership_inference_proxy.auc.toFixed(3)}
              sublabel={t('privacy.miaAucSub', {
                adv: report.metrics.membership_inference_proxy.advantage.toFixed(3),
              })}
              icon={ShieldAlert}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {[
              {
                title: t('privacy.cardExactTitle'),
                stats: [
                  `Matched rows: ${report.metrics.exact_duplication.count.toLocaleString()}`,
                  `Rate: ${report.metrics.exact_duplication.rate_pct}%`,
                ],
                desc: report.metrics.exact_duplication.description,
              },
              {
                title: t('privacy.cardDcrTitle'),
                stats: [
                  `Median Synth→Real: ${report.metrics.nearest_neighbor_dcr.median_synth_to_real}`,
                  `Baseline Real→Real: ${report.metrics.nearest_neighbor_dcr.median_real_to_real_baseline}`,
                  `Ratio: ${report.metrics.nearest_neighbor_dcr.ratio_sr_to_rr}`,
                ],
                desc: report.metrics.nearest_neighbor_dcr.description,
              },
              {
                title: t('privacy.cardNndrTitle'),
                stats: [
                  `Median NNDR: ${report.metrics.memorization_nndr.median_nndr}`,
                  `Low NNDR (<0.5): ${report.metrics.memorization_nndr.low_nndr_rate_pct}%`,
                  `Near-copy: ${report.metrics.memorization_nndr.near_copy_rate_pct}%`,
                ],
                desc: report.metrics.memorization_nndr.description,
              },
              {
                title: t('privacy.cardMiaTitle'),
                stats: [
                  `AUC: ${report.metrics.membership_inference_proxy.auc.toFixed(4)}`,
                  `Advantage: ${report.metrics.membership_inference_proxy.advantage.toFixed(4)}`,
                ],
                desc: report.metrics.membership_inference_proxy.description,
              },
              {
                title: t('privacy.cardAttrTitle'),
                stats: [
                  `QIs: ${report.metrics.attribute_disclosure.quasi_identifiers.join(', ') || t('common.none')}`,
                  `Target: ${report.metrics.attribute_disclosure.sensitive_column || 'N/A'}`,
                  `QI match: ${report.metrics.attribute_disclosure.qi_match_rate_pct}%`,
                  `Alignment: ${report.metrics.attribute_disclosure.sensitive_alignment_pct}%`,
                ],
                desc: report.metrics.attribute_disclosure.description,
              },
            ].map((item) => (
              <Card key={item.title} className="p-5">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#17243A]">{item.title}</h3>
                  <InfoTooltip text={item.desc} />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.stats.map((st) => (
                    <span
                      key={st}
                      className="rounded-md border border-[#E5E1D8] bg-[#F7F5EF] px-2.5 py-1 font-mono text-[11px] text-[#263650]"
                    >
                      {st}
                    </span>
                  ))}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#606875]">{item.desc}</p>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="border-[#ECD6AF] p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#7A4E0F]">
                <AlertTriangle className="h-4 w-4 text-[#9A6314]" /> {t('privacy.warningsTitle')}
              </h3>
              <ul className="space-y-2 text-xs leading-relaxed text-[#263650]">
                {report.warnings.map((w, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-[#9A6314]">•</span>
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#17243A]">
                <Info className="h-4 w-4 text-[#263650]" /> {t('privacy.limitationsTitle')}
              </h3>
              <ul className="space-y-2 text-xs leading-relaxed text-[#606875]">
                {report.limitations.map((l, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-[#898B8D]">–</span>
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
