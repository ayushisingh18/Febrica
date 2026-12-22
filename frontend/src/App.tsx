import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { LanguageProvider } from './i18n';
import { ProtectedRoute } from './components/ProtectedRoute';
import { FebricaSplashLoader } from './components/FebricaLogo';
import { AppLayout } from './layouts/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { DatasetsPage } from './pages/DatasetsPage';
import { ProfilingPage } from './pages/ProfilingPage';
import { GeneratePage } from './pages/GeneratePage';
import { EvaluationPage } from './pages/EvaluationPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { BenchmarkPage } from './pages/BenchmarkPage';
import { HistoryPage } from './pages/HistoryPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const LandingPage = lazy(() => import('./pages/LandingPage'));

function HomeEntry() {
  const { user, loading } = useAuth();
  if (loading) return <FebricaSplashLoader />;
  if (!user) {
    return (
      <Suspense fallback={<FebricaSplashLoader />}>
        <LandingPage />
      </Suspense>
    );
  }
  return <Navigate to="/dashboard" replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route
                path="/welcome"
                element={
                  <Suspense fallback={<FebricaSplashLoader />}>
                    <LandingPage />
                  </Suspense>
                }
              />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/" element={<HomeEntry />} />
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/datasets" element={<DatasetsPage />} />
                <Route path="/profiling" element={<ProfilingPage />} />
                <Route path="/generate" element={<GeneratePage />} />
                <Route path="/evaluation" element={<EvaluationPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/benchmark" element={<BenchmarkPage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
