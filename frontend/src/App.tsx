import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { HomePage } from './pages/HomePage';
import { ExploreItemsPage } from './pages/ExploreItemsPage';
import { MyCasesPage } from './pages/MyCasesPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { OfflinePage } from './pages/OfflinePage';

// Lazy-load heavier multi-step, React Flow, and map modules for fast initial load
const ReportLostPage = lazy(() =>
  import('./pages/ReportLostPage').then((m) => ({ default: m.ReportLostPage })),
);
const ReportFoundPage = lazy(() =>
  import('./pages/ReportFoundPage').then((m) => ({ default: m.ReportFoundPage })),
);
const StandardInvestigationPage = lazy(() =>
  import('./pages/StandardInvestigationPage').then((m) => ({ default: m.StandardInvestigationPage })),
);
const PossibleMatchDetailsPage = lazy(() =>
  import('./pages/PossibleMatchDetailsPage').then((m) => ({ default: m.PossibleMatchDetailsPage })),
);
const AdvancedInvestigationPage = lazy(() =>
  import('./pages/AdvancedInvestigationPage').then((m) => ({ default: m.AdvancedInvestigationPage })),
);
const PrivateOwnershipCheckPage = lazy(() =>
  import('./pages/PrivateOwnershipCheckPage').then((m) => ({ default: m.PrivateOwnershipCheckPage })),
);
const RecoveryPage = lazy(() =>
  import('./pages/RecoveryPage').then((m) => ({ default: m.RecoveryPage })),
);
const SuccessfulRecoveryPage = lazy(() =>
  import('./pages/SuccessfulRecoveryPage').then((m) => ({ default: m.SuccessfulRecoveryPage })),
);
const OngoingSearchPage = lazy(() =>
  import('./pages/OngoingSearchPage').then((m) => ({ default: m.OngoingSearchPage })),
);
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

const RouteFallback: React.FC = () => (
  <div className="min-h-screen bg-ivory text-muted flex items-center justify-center font-mono text-xs">
    Loading TRACE...
  </div>
);

export const App: React.FC = () => {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        {isOffline ? (
          <OfflinePage />
        ) : (
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/report-lost" element={<ReportLostPage />} />
              <Route path="/report-found" element={<ReportFoundPage />} />
              <Route path="/explore" element={<ExploreItemsPage />} />
              <Route path="/items/:reportId" element={<PossibleMatchDetailsPage />} />
              <Route path="/cases" element={<MyCasesPage />} />
              <Route path="/cases/:caseId" element={<StandardInvestigationPage />} />
              <Route path="/cases/:caseId/searching" element={<OngoingSearchPage />} />
              <Route path="/cases/:caseId/matches/:matchId" element={<PossibleMatchDetailsPage />} />
              <Route path="/cases/:caseId/advanced" element={<AdvancedInvestigationPage />} />
              <Route path="/cases/:caseId/verify/:claimId" element={<PrivateOwnershipCheckPage />} />
              <Route path="/recovery" element={<RecoveryPage />} />
              <Route path="/recovery/:caseId" element={<RecoveryPage />} />
              <Route path="/recovery/:caseId/complete" element={<SuccessfulRecoveryPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/offline" element={<OfflinePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        )}
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
