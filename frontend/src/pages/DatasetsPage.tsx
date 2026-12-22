import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { datasetsApi } from '../services/api';
import { useTranslation } from '../i18n';
import type { Dataset, DatasetPreview, SampleDatasetInfo } from '../types';
import { extractApiError, formatBytes, formatDate, formatNumber } from '../utils/format';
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
  SuccessBanner,
} from '../components/ui';

export function DatasetsPage() {
  const { t } = useTranslation();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [samples, setSamples] = useState<SampleDatasetInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [importingKey, setImportingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadedDataset, setUploadedDataset] = useState<Dataset | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [datasetName, setDatasetName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<DatasetPreview | null>(null);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ds, sm] = await Promise.all([datasetsApi.list(), datasetsApi.samples()]);
      setDatasets(ds);
      setSamples(sm);
    } catch (err) {
      setError(extractApiError(err, t('datasets.loadError')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const acceptFile = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError(t('datasets.csvOnlyError'));
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    acceptFile(e.dataTransfer.files?.[0]);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError(t('datasets.chooseFileError'));
      return;
    }
    setUploading(true);
    setUploadProgress(5);
    setError(null);
    setSuccessMsg(null);
    setUploadedDataset(null);
    try {
      const created = await datasetsApi.upload(
        selectedFile,
        datasetName.trim() || undefined,
        description.trim() || undefined,
        (pct) => setUploadProgress(Math.max(10, pct))
      );
      setUploadProgress(100);
      setUploadedDataset(created);
      setSuccessMsg(
        t('datasets.uploadSuccess', {
          name: created.name,
          rows: created.row_count.toLocaleString(),
          cols: created.column_count,
        })
      );
      setSelectedFile(null);
      setDatasetName('');
      setDescription('');
      if (fileRef.current) fileRef.current.value = '';
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, t('datasets.uploadError')));
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 600);
    }
  };

  const handleImportSample = async (key: string) => {
    setImportingKey(key);
    setError(null);
    setSuccessMsg(null);
    setUploadedDataset(null);
    try {
      const created = await datasetsApi.importSample(key);
      setUploadedDataset(created);
      setSuccessMsg(t('datasets.sampleLoaded', { name: created.name }));
      await loadAll();
    } catch (err) {
      setError(extractApiError(err, t('datasets.sampleError')));
    } finally {
      setImportingKey(null);
    }
  };

  const handlePreview = async (ds: Dataset) => {
    setPreviewTitle(ds.name);
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewData(null);
    try {
      const res = await datasetsApi.preview(ds.id, 0, 40);
      setPreviewData(res);
    } catch (err) {
      setError(extractApiError(err, t('datasets.previewError')));
      setPreviewOpen(false);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDelete = async (ds: Dataset) => {
    if (!window.confirm(t('datasets.deleteConfirm', { name: ds.name }))) return;
    setError(null);
    try {
      await datasetsApi.remove(ds.id);
      setDatasets((prev) => prev.filter((item) => item.id !== ds.id));
    } catch (err) {
      setError(extractApiError(err, t('datasets.deleteError')));
    }
  };

  return (
    <div>
      <PageHeader title={t('datasets.title')} description={t('datasets.subtitle')} />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
      {successMsg && (
        <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)}>
          {uploadedDataset && (
            <div className="flex flex-wrap gap-2 pl-6 pt-1">
              <Link to={`/profiling?dataset=${uploadedDataset.id}`}>
                <Button size="sm" variant="primary">
                  <Activity className="h-3.5 w-3.5" /> {t('datasets.nextStepProfile')}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
              <Link to={`/generate?dataset=${uploadedDataset.id}`}>
                <Button size="sm" variant="secondary">
                  <Sparkles className="h-3.5 w-3.5" /> {t('datasets.nextStepGenerate')}
                </Button>
              </Link>
            </div>
          )}
        </SuccessBanner>
      )}

      {/* Drag & Drop Upload Experience */}
      <Card className="mb-7 p-6">
        <h2 className="mb-4 text-sm font-semibold text-[#17243A]">{t('datasets.uploadTitle')}</h2>
        <form onSubmit={handleUpload} className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
            className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-9 text-center transition-colors cursor-pointer ${
              dragging
                ? 'border-[#17243A] bg-[#F0EDE4]'
                : 'border-[#CFC9BB] bg-[#FAF9F5] hover:border-[#17243A]/60 hover:bg-[#F4F1E9]'
            }`}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => acceptFile(e.target.files?.[0])}
            />
            <div className="rounded-lg border border-[#E5E1D8] bg-white p-2.5 text-[#17243A]">
              <Upload className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-[#17243A]">{t('datasets.dragDropTitle')}</p>
            <p className="mt-0.5 text-xs text-[#606875]">{t('datasets.dragDropSubtitle')}</p>
            <span className="mt-3 inline-flex items-center rounded-md border border-[#D9D4C7] bg-white px-3 py-1.5 text-xs font-medium text-[#17243A]">
              {t('datasets.browseFiles')}
            </span>
            <p className="mt-3 text-[11px] text-[#898B8D]">{t('datasets.formatHint')}</p>
          </div>

          {selectedFile && (
            <div className="flex items-center justify-between rounded-lg border border-[#E5E1D8] bg-[#F7F5EF] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#17243A]" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#17243A]">{selectedFile.name}</p>
                  <p className="text-[11px] text-[#898B8D]">{formatBytes(selectedFile.size)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  if (fileRef.current) fileRef.current.value = '';
                }}
                className="rounded p-1 text-[#606875] hover:bg-[#E5E1D8] hover:text-[#17243A] cursor-pointer"
                title={t('datasets.removeFile')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {uploading && uploadProgress > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#606875]">
                <span>{t('datasets.uploading')}</span>
                <span className="font-mono">{uploadProgress}%</span>
              </div>
              <ProgressBar value={uploadProgress} />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label className="mb-1 block text-xs font-medium text-[#263650]">{t('datasets.nameLabel')}</label>
              <input
                type="text"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                placeholder={t('datasets.namePlaceholder')}
                className="fb-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-5">
              <label className="mb-1 block text-xs font-medium text-[#263650]">{t('datasets.descLabel')}</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('datasets.descPlaceholder')}
                className="fb-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end md:col-span-3">
              <Button type="submit" loading={uploading} className="w-full py-2">
                {t('datasets.uploadBtn')}
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {/* Built-in Sample Datasets */}
      {samples.length > 0 && (
        <div className="mb-7">
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#898B8D]">
            {t('datasets.samplesTitle')}
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {samples.map((s) => (
              <Card key={s.key} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#17243A]">{s.name}</h3>
                    <Badge tone="neutral">{s.task_hint}</Badge>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#606875]">{s.description}</p>
                  <p className="font-tabular mt-2.5 font-mono text-[11px] text-[#898B8D]">
                    {s.rows.toLocaleString()} {t('common.rows')} · {s.columns} {t('common.cols')} · {s.target_column}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4 w-full"
                  loading={importingKey === s.key}
                  onClick={() => handleImportSample(s.key)}
                >
                  {t('datasets.loadSample')}
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Dataset Listing */}
      {loading ? (
        <LoadingState />
      ) : datasets.length === 0 ? (
        <EmptyState
          icon={Database}
          title={t('datasets.emptyTitle')}
          description={t('datasets.emptyDescription')}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E1D8] bg-[#FAF9F5] text-[#606875]">
                  <th className="px-4 py-3 font-medium">{t('datasets.colDataset')}</th>
                  <th className="px-4 py-3 font-medium">{t('datasets.colDimensions')}</th>
                  <th className="px-4 py-3 font-medium">{t('datasets.colFeatures')}</th>
                  <th className="px-4 py-3 font-medium">{t('datasets.colQualityFlags')}</th>
                  <th className="px-4 py-3 font-medium">{t('datasets.colSize')}</th>
                  <th className="px-4 py-3 font-medium">{t('datasets.colUploaded')}</th>
                  <th className="px-4 py-3 text-right font-medium">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE4]">
                {datasets.map((ds) => (
                  <tr key={ds.id} className="hover:bg-[#FAF9F5]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#17243A]">{ds.name}</span>
                        {ds.is_sample && <Badge tone="navy">{t('common.sample')}</Badge>}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#898B8D]">{ds.original_filename}</p>
                    </td>
                    <td className="font-tabular px-4 py-3 font-mono text-[#263650]">
                      {formatNumber(ds.row_count)} × {ds.column_count}
                    </td>
                    <td className="px-4 py-3 text-[#263650]">
                      {t('datasets.numLabel', { count: ds.numerical_columns.length })}
                      <span className="mx-1.5 text-[#D3CEC2]">·</span>
                      {t('datasets.catLabel', { count: ds.categorical_columns.length })}
                    </td>
                    <td className="px-4 py-3">
                      {ds.missing_values_count > 0 ? (
                        <Badge tone="amber">
                          {ds.missing_values_count} {t('common.missing')}
                        </Badge>
                      ) : (
                        <Badge tone="emerald">{t('common.noMissing')}</Badge>
                      )}
                      {ds.duplicate_rows_count > 0 && (
                        <span className="ml-1.5 text-[11px] text-[#898B8D]">
                          {ds.duplicate_rows_count} {t('common.duplicate')}
                        </span>
                      )}
                    </td>
                    <td className="font-tabular px-4 py-3 font-mono text-[#606875]">
                      {formatBytes(ds.file_size_bytes)}
                    </td>
                    <td className="px-4 py-3 text-[#606875]">{formatDate(ds.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handlePreview(ds)}
                          title={t('common.preview')}
                          className="rounded-md p-1.5 text-[#606875] hover:bg-[#F0EDE4] hover:text-[#17243A] cursor-pointer"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <Link
                          to={`/profiling?dataset=${ds.id}`}
                          title={t('nav.profiling')}
                          className="rounded-md p-1.5 text-[#606875] hover:bg-[#F0EDE4] hover:text-[#17243A]"
                        >
                          <Activity className="h-4 w-4" />
                        </Link>
                        <Link
                          to={`/generate?dataset=${ds.id}`}
                          title={t('nav.generate')}
                          className="rounded-md p-1.5 text-[#606875] hover:bg-[#F0EDE4] hover:text-[#17243A]"
                        >
                          <Sparkles className="h-4 w-4" />
                        </Link>
                        <button
                          onClick={() => datasetsApi.download(ds.id, ds.original_filename)}
                          title={t('common.download')}
                          className="rounded-md p-1.5 text-[#606875] hover:bg-[#F0EDE4] hover:text-[#1E6B4B] cursor-pointer"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(ds)}
                          title={t('common.delete')}
                          className="rounded-md p-1.5 text-[#606875] hover:bg-[#FCEEEE] hover:text-[#9B2C2C] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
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

      {/* Preview Modal */}
      <Modal
        open={previewOpen}
        title={`${t('datasets.previewTitle')} — ${previewTitle}`}
        onClose={() => setPreviewOpen(false)}
        maxWidth="max-w-5xl"
      >
        {previewLoading ? (
          <LoadingState />
        ) : previewData ? (
          <>
            <p className="mb-3 text-xs text-[#606875]">
              {t('datasets.previewCaption', {
                shown: previewData.preview_rows,
                total: previewData.total_rows.toLocaleString(),
              })}
            </p>
            <div className="overflow-x-auto rounded-lg border border-[#E5E1D8]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E1D8] bg-[#FAF9F5]">
                    {previewData.columns.map((c) => (
                      <th key={c} className="whitespace-nowrap px-3 py-2 font-semibold text-[#17243A]">
                        <div>{c}</div>
                        <div className="font-mono text-[10px] font-normal text-[#898B8D]">
                          {previewData.dtypes[c] || 'text'}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE4]">
                  {previewData.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[#FAF9F5]">
                      {previewData.columns.map((c) => (
                        <td key={c} className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-[#263650]">
                          {row[c] === null || row[c] === undefined ? (
                            <span className="italic text-[#9A6314]">null</span>
                          ) : (
                            String(row[c])
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  );
}
