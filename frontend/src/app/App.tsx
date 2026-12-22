import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { OnboardingProvider } from '@/features/onboarding/OnboardingProvider';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { NotificationsProvider } from '@/features/notifications/NotificationsProvider';
import { AppLayout } from '@/widgets/app-layout/AppLayout';
import { OnboardingLayout } from '@/widgets/onboarding/OnboardingLayout';
import { RegisterPage } from '@/pages/register/RegisterPage';
import { ProfileSetupPage } from '@/pages/register-profile/ProfileSetupPage';
import { RegistrationSuccessPage } from '@/pages/register-success/RegistrationSuccessPage';
import { InitialSetupPage } from '@/pages/initial-setup/InitialSetupPage';
import DashboardPage from '@/pages/dashboard/DashboardPage';
import { AuthPage } from '@/pages/auth/AuthPage';
import { MorePage } from '@/pages/more/MorePage';
import { MoreSettingsPage } from '@/pages/more/MoreSettingsPage';
import { SupportPage } from '@/pages/more/SupportPage';
import { AboutPage, FaqPage } from '@/pages/more/HelpPages';
import { NotFoundPage } from '@/pages/not-found/NotFoundPage';
import { RouteEffects } from './RouteEffects';

const AdminRoutes = lazy(() => import('@/pages/admin/AdminRoutes'));
const ProfileRoutes = lazy(() => import('@/pages/profile/ProfileRoutes'));
const AnalyticsPage = lazy(() => import('@/pages/analytics/AnalyticsPage'));

const PersonalCategoriesPage = lazy(() => import('@/pages/transactions/PersonalCategoriesPage').then((module) => ({ default: module.PersonalCategoriesPage })));
const TransactionsPage = lazy(() => import('@/pages/transactions/TransactionsPage').then((module) => ({ default: module.TransactionsPage })));
const GoalsPage = lazy(() => import('@/pages/goals/GoalsPage').then((module) => ({ default: module.GoalsPage })));
const SavingsCalculatorPage = lazy(() => import('@/pages/more/SavingsCalculatorPage').then((module) => ({ default: module.SavingsCalculatorPage })));
const KnowledgePage = lazy(() => import('@/pages/more/KnowledgePage').then((module) => ({ default: module.KnowledgePage })));
const ArticlePage = lazy(() => import('@/pages/more/ArticlePage').then((module) => ({ default: module.ArticlePage })));
const DiscountsPage = lazy(() => import('@/pages/discounts/DiscountsPage').then((module) => ({ default: module.DiscountsPage })));

export function App() {
  return (
    <AuthProvider><OnboardingProvider><NotificationsProvider>
      <BrowserRouter>
        <RouteEffects />
        <Suspense fallback={<p className="p-8" role="status">Загружаем страницу…</p>}>
          <Routes>
            <Route path="admin/*" element={<AdminRoutes />} />
            <Route path="welcome" element={<Navigate to="/" replace />} />
            <Route element={<OnboardingLayout />}>
              <Route path="register" element={<RegisterPage />} />
              <Route path="register/profile" element={<ProfileSetupPage />} />
              <Route path="register/success" element={<RegistrationSuccessPage />} />
              <Route path="setup" element={<InitialSetupPage />} />
            </Route>
            <Route element={<AppLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="dashboard" element={<Navigate to="/" replace />} />
              <Route path="transactions" element={<TransactionsPage />} />
              <Route path="transactions/categories" element={<PersonalCategoriesPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="goals" element={<GoalsPage />} />
              <Route path="goals/:goalId" element={<GoalsPage />} />
              <Route path="discounts" element={<DiscountsPage />} />
              <Route path="more" element={<MorePage />} />
              <Route path="more/calculator" element={<SavingsCalculatorPage />} />
              <Route path="more/settings" element={<MoreSettingsPage />} />
              <Route path="more/knowledge" element={<KnowledgePage />} />
              <Route path="more/knowledge/:articleId" element={<ArticlePage />} />
              <Route path="more/faq" element={<FaqPage />} />
              <Route path="more/support" element={<SupportPage />} />
              <Route path="more/about" element={<AboutPage />} />
              <Route path="more/profile/*" element={<ProfileRoutes />} />
              <Route path="auth" element={<AuthPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </NotificationsProvider></OnboardingProvider></AuthProvider>
  );
}
