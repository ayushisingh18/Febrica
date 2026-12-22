import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTranslation } from '../i18n';
import { extractApiError } from '../utils/format';
import { FebricaLogo } from '../components/FebricaLogo';
import { Button, ErrorBanner, LanguageSwitch, ThemeToggle } from '../components/ui';

export function RegisterPage() {
  const { register } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError(t('auth.passwordMinError'));
      return;
    }
    setLoading(true);
    try {
      await register(fullName.trim(), email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(extractApiError(err, t('auth.registerError')));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5EF]">
      <div className="flex items-center justify-between px-6 py-4">
        <Link to="/welcome">
          <FebricaLogo size={28} />
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md animate-fb-fade">
          <div className="mb-7 text-center">
            <div className="mb-3 inline-flex justify-center">
              <FebricaLogo size={44} showTagline tagline={t('brand.tagline')} />
            </div>
            <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#17243A]">
              {t('auth.registerTitle')}
            </h1>
            <p className="mt-1.5 text-sm text-[#606875]">{t('auth.registerSubtitle')}</p>
          </div>

          <div className="fb-card p-7">
            {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#263650]">
                  {t('auth.fullName')}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#898B8D]" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t('auth.fullNamePlaceholder')}
                    className="fb-input w-full py-2.5 pl-9 pr-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#263650]">
                  {t('auth.email')}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#898B8D]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className="fb-input w-full py-2.5 pl-9 pr-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#263650]">
                  {t('auth.password')}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#898B8D]" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.passwordMinPlaceholder')}
                    className="fb-input w-full py-2.5 pl-9 pr-3 text-sm"
                  />
                </div>
              </div>

              <Button type="submit" loading={loading} className="mt-1 w-full py-2.5">
                {t('auth.registerBtn')}
              </Button>
            </form>

            <p className="mt-5 text-center text-xs text-[#606875]">
              {t('auth.haveAccount')}{' '}
              <Link to="/login" className="font-semibold text-[#17243A] underline underline-offset-4 hover:text-[#263650]">
                {t('auth.signInLink')}
              </Link>
            </p>
          </div>
          <p className="mt-6 text-center text-[11px] tracking-wide text-[#898B8D]">
            {t('brand.philosophy')}
          </p>
        </div>
      </div>
    </div>
  );
}
