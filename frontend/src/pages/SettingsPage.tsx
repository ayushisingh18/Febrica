import React, { useEffect, useState } from 'react';
import { Globe, Moon, Server, ShieldCheck, Sun, User } from 'lucide-react';
import { api, authApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useTranslation } from '../i18n';
import { extractApiError } from '../utils/format';
import { Badge, Button, Card, ErrorBanner, PageHeader, SuccessBanner } from '../components/ui';

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { lang, setLang, t } = useTranslation();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [health, setHealth] = useState<{ status: string; database_dialect: string; environment: string } | null>(null);

  useEffect(() => {
    api.get('/health').then((r) => setHealth(r.data)).catch(() => null);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await authApi.updateMe({
        full_name: fullName.trim() || undefined,
        current_password: currentPassword || undefined,
        new_password: newPassword || undefined,
      });
      await refreshUser();
      setCurrentPassword('');
      setNewPassword('');
      setSuccess(t('settings.saveSuccess'));
    } catch (err) {
      setError(extractApiError(err, t('settings.saveError')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader title={t('settings.title')} description={t('settings.subtitle')} />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
      {success && <SuccessBanner message={success} onDismiss={() => setSuccess(null)} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Appearance / Theme Card */}
          <Card className="p-6">
            <h2 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-[#17243A]">
              {theme === 'dark' ? (
                <Moon className="h-4 w-4 text-[#17243A]" />
              ) : (
                <Sun className="h-4 w-4 text-[#17243A]" />
              )}{' '}
              {t('settings.themeTitle')}
            </h2>
            <p className="mb-4 text-xs text-[#606875]">{t('settings.themeDesc')}</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'border-[#17243A] bg-[#17243A] text-[#F7F5EF]'
                    : 'border-[#E5E1D8] bg-[#FAF9F5] text-[#263650] hover:border-[#CFC9BB]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Sun className="h-4 w-4" />
                  <span>{t('settings.lightLabel')}</span>
                </div>
                <div
                  className={`mt-1 text-[11px] font-normal ${
                    theme === 'light' ? 'opacity-80' : 'text-[#898B8D]'
                  }`}
                >
                  {t('settings.lightDesc')}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'border-[#17243A] bg-[#17243A] text-[#F7F5EF]'
                    : 'border-[#E5E1D8] bg-[#FAF9F5] text-[#263650] hover:border-[#CFC9BB]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Moon className="h-4 w-4" />
                  <span>{t('settings.darkLabel')}</span>
                </div>
                <div
                  className={`mt-1 text-[11px] font-normal ${
                    theme === 'dark' ? 'opacity-80' : 'text-[#898B8D]'
                  }`}
                >
                  {t('settings.darkDesc')}
                </div>
              </button>
            </div>
          </Card>

          {/* Language Preference Card */}
          <Card className="p-6">
            <h2 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-[#17243A]">
              <Globe className="h-4 w-4 text-[#17243A]" /> {t('settings.languageTitle')}
            </h2>
            <p className="mb-4 text-xs text-[#606875]">{t('settings.languageDesc')}</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'border-[#17243A] bg-[#17243A] text-[#F7F5EF]'
                    : 'border-[#E5E1D8] bg-[#FAF9F5] text-[#263650] hover:border-[#CFC9BB]'
                }`}
              >
                <div>{t('settings.englishLabel')}</div>
                <div className={`mt-0.5 text-[11px] font-normal ${lang === 'en' ? 'text-[#F0EDE4]/80' : 'text-[#898B8D]'}`}>
                  Default interface language
                </div>
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                className={`rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                  lang === 'hi'
                    ? 'border-[#17243A] bg-[#17243A] text-[#F7F5EF]'
                    : 'border-[#E5E1D8] bg-[#FAF9F5] text-[#263650] hover:border-[#CFC9BB]'
                }`}
              >
                <div>{t('settings.hindiLabel')}</div>
                <div className={`mt-0.5 text-[11px] font-normal ${lang === 'hi' ? 'text-[#F0EDE4]/80' : 'text-[#898B8D]'}`}>
                  संपूर्ण हिंदी इंटरफ़ेस
                </div>
              </button>
            </div>
          </Card>

          {/* Profile & Security Card */}
          <Card className="p-6">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#17243A]">
              <User className="h-4 w-4 text-[#17243A]" /> {t('settings.profileTitle')}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#263650]">{t('settings.email')}</label>
                <input type="email" disabled value={user?.email || ''} className="fb-input w-full px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#263650]">{t('settings.fullName')}</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="fb-input w-full px-3 py-2 text-sm"
                />
              </div>

              <div className="border-t border-[#E5E1D8] pt-4">
                <p className="mb-3 text-xs font-semibold text-[#263650]">{t('settings.passwordSection')}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[#606875]">{t('settings.currentPassword')}</label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="fb-input w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#606875]">{t('settings.newPassword')}</label>
                    <input
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="fb-input w-full px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <Button type="submit" loading={saving}>
                {t('common.save')}
              </Button>
            </form>
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#17243A]">
              <Server className="h-4 w-4 text-[#263650]" /> {t('settings.backendTitle')}
            </h2>
            {health ? (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#606875]">{t('settings.apiStatus')}</span>
                  <Badge tone="emerald">{health.status}</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#606875]">{t('settings.dbDialect')}</span>
                  <span className="font-mono font-medium text-[#17243A]">{health.database_dialect}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#606875]">{t('settings.environment')}</span>
                  <span className="font-mono font-medium text-[#17243A]">{health.environment}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#898B8D]">{t('settings.backendUnreachable')}</p>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#17243A]">
              <ShieldCheck className="h-4 w-4 text-[#1E6B4B]" /> {t('settings.governanceTitle')}
            </h2>
            <ul className="space-y-2 text-xs leading-relaxed text-[#606875]">
              <li>• {t('settings.gov1')}</li>
              <li>• {t('settings.gov2')}</li>
              <li>• {t('settings.gov3')}</li>
              <li>• {t('settings.gov4')}</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
