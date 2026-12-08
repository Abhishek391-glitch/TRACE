import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { HomePage } from './pages/HomePage';
import { ReportLostPage } from './pages/ReportLostPage';
import { ReportFoundPage } from './pages/ReportFoundPage';
import { ExploreItemsPage } from './pages/ExploreItemsPage';
import { MyCasesPage } from './pages/MyCasesPage';
import { StandardInvestigationPage } from './pages/StandardInvestigationPage';
import { PossibleMatchDetailsPage } from './pages/PossibleMatchDetailsPage';
import { AdvancedInvestigationPage } from './pages/AdvancedInvestigationPage';
import { PrivateOwnershipCheckPage } from './pages/PrivateOwnershipCheckPage';
import { RecoveryPage } from './pages/RecoveryPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SuccessfulRecoveryPage } from './pages/SuccessfulRecoveryPage';
import { OngoingSearchPage } from './pages/OngoingSearchPage';
import { AuthPage } from './pages/AuthPage';
import { SettingsPage } from './pages/SettingsPage';
import { OfflinePage } from './pages/OfflinePage';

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
        )}
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
