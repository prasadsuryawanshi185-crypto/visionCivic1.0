import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UserRole } from './types';
import { PublicLayout } from './components/Layout/PublicLayout';
import { PortalLayout } from './components/Layout/PortalLayout';
import { LoadingState } from './components/ui/Primitives';

// Public pages
import { LandingPage } from './pages/public/LandingPage';
import { AboutPage, FeaturesPage, HowItWorksPage } from './pages/public/InfoPages';
import { PublicTransparencyPage } from './pages/public/PublicTransparencyPage';
import { ForgotPasswordPage, LoginPage, RegisterPage } from './pages/public/AuthPages';

// Shared issue detail
import { IssueDetailPage } from './pages/IssueDetailPage';

// Citizen pages
import { CitizenDashboard } from './pages/citizen/CitizenDashboard';
import { ReportPage } from './pages/citizen/ReportPage';
import {
  CitizenProfilePage,
  CivicCreditsPage,
  MyComplaintsPage,
  NotificationsPage,
} from './pages/citizen/CitizenAccountPages';

// Authority pages
import { AuthorityOverview } from './pages/authority/AuthorityOverview';
import { ComplaintManagementPage } from './pages/authority/ComplaintManagementPage';
import { PriorityQueuePage } from './pages/authority/PriorityQueuePage';
import { IntelligenceCenterPage } from './pages/authority/IntelligenceCenterPage';
import { MonsoonModePage, WardHealthPage } from './pages/authority/MonsoonAndWardPages';
import { AICopilotPage } from './pages/authority/AICopilotPage';
import {
  AnalyticsAndReportsPage,
  BudgetTrackerPage,
  ContractorsPage,
  DepartmentsPage,
  EscalationCenterPage,
  MaintenanceCalendarPage,
  RepairVerificationQueuePage,
} from './pages/authority/OperationsPages';

// Contractor pages
import { ContractorPortalPage } from './pages/contractor/ContractorPortalPage';

const ProtectedPortal: React.FC<{ roles: UserRole[]; children: React.ReactNode }> = ({ roles, children }) => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState />;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) {
    const fallback =
      user.role === 'AUTHORITY'
        ? '/authority'
        : user.role === 'CONTRACTOR'
        ? '/contractor'
        : user.role === 'CITIZEN'
        ? '/citizen'
        : '/transparency';
    return <Navigate to={fallback} replace />;
  }
  return <PortalLayout>{children}</PortalLayout>;
};

const SmartIssueDetailWrapper: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState />;
  if (user && user.role !== 'PUBLIC') {
    return (
      <PortalLayout>
        <IssueDetailPage />
      </PortalLayout>
    );
  }
  return (
    <PublicLayout>
      <IssueDetailPage />
    </PublicLayout>
  );
};

const DashboardRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState />;
  if (user?.role === 'AUTHORITY') return <Navigate to="/authority" replace />;
  if (user?.role === 'CONTRACTOR') return <Navigate to="/contractor" replace />;
  if (user?.role === 'CITIZEN') return <Navigate to="/citizen" replace />;
  return <Navigate to="/transparency" replace />;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Website */}
          <Route path="/" element={<PublicLayout><LandingPage /></PublicLayout>} />
          <Route path="/about" element={<PublicLayout><AboutPage /></PublicLayout>} />
          <Route path="/features" element={<PublicLayout><FeaturesPage /></PublicLayout>} />
          <Route path="/how-it-works" element={<PublicLayout><HowItWorksPage /></PublicLayout>} />
          <Route path="/transparency" element={<PublicLayout><PublicTransparencyPage /></PublicLayout>} />
          <Route path="/map" element={<PublicLayout><PublicTransparencyPage mapOnly /></PublicLayout>} />
          <Route path="/login" element={<PublicLayout><LoginPage /></PublicLayout>} />
          <Route path="/register" element={<PublicLayout><RegisterPage /></PublicLayout>} />
          <Route path="/forgot-password" element={<PublicLayout><ForgotPasswordPage /></PublicLayout>} />

          {/* Legacy compatibility routes */}
          <Route path="/dashboard" element={<DashboardRedirect />} />
          <Route path="/report" element={<Navigate to="/citizen/report" replace />} />

          {/* Shared Complaint Detail (auto adapts shell by role) */}
          <Route path="/issues/:id" element={<SmartIssueDetailWrapper />} />

          {/* Citizen Portal (also allow anonymous /citizen/report if user prefers quick public reporting or prompt? Keep role-guarded to CITIZEN/AUTHORITY) */}
          <Route path="/citizen" element={<ProtectedPortal roles={['CITIZEN', 'AUTHORITY']}><CitizenDashboard /></ProtectedPortal>} />
          <Route path="/citizen/report" element={<ProtectedPortal roles={['CITIZEN', 'AUTHORITY']}><ReportPage /></ProtectedPortal>} />
          <Route path="/citizen/complaints" element={<ProtectedPortal roles={['CITIZEN', 'AUTHORITY']}><MyComplaintsPage /></ProtectedPortal>} />
          <Route path="/citizen/notifications" element={<ProtectedPortal roles={['CITIZEN', 'AUTHORITY', 'CONTRACTOR']}><NotificationsPage /></ProtectedPortal>} />
          <Route path="/citizen/credits" element={<ProtectedPortal roles={['CITIZEN', 'AUTHORITY']}><CivicCreditsPage /></ProtectedPortal>} />
          <Route path="/citizen/profile" element={<ProtectedPortal roles={['CITIZEN', 'AUTHORITY', 'CONTRACTOR']}><CitizenProfilePage /></ProtectedPortal>} />

          {/* Municipal Authority Portal */}
          <Route path="/authority" element={<ProtectedPortal roles={['AUTHORITY']}><AuthorityOverview /></ProtectedPortal>} />
          <Route path="/authority/complaints" element={<ProtectedPortal roles={['AUTHORITY']}><ComplaintManagementPage /></ProtectedPortal>} />
          <Route path="/authority/priority" element={<ProtectedPortal roles={['AUTHORITY']}><PriorityQueuePage /></ProtectedPortal>} />
          <Route path="/authority/map" element={<ProtectedPortal roles={['AUTHORITY']}><PublicTransparencyPage mapOnly /></ProtectedPortal>} />
          <Route path="/authority/intelligence" element={<ProtectedPortal roles={['AUTHORITY']}><IntelligenceCenterPage defaultTab="predictive" /></ProtectedPortal>} />
          <Route path="/authority/predictive" element={<ProtectedPortal roles={['AUTHORITY']}><IntelligenceCenterPage defaultTab="predictive" /></ProtectedPortal>} />
          <Route path="/authority/root-cause" element={<ProtectedPortal roles={['AUTHORITY']}><IntelligenceCenterPage defaultTab="root-cause" /></ProtectedPortal>} />
          <Route path="/authority/clusters" element={<ProtectedPortal roles={['AUTHORITY']}><IntelligenceCenterPage defaultTab="clusters" /></ProtectedPortal>} />
          <Route path="/authority/monsoon" element={<ProtectedPortal roles={['AUTHORITY']}><MonsoonModePage /></ProtectedPortal>} />
          <Route path="/authority/wards" element={<ProtectedPortal roles={['AUTHORITY']}><WardHealthPage /></ProtectedPortal>} />
          <Route path="/authority/departments" element={<ProtectedPortal roles={['AUTHORITY']}><DepartmentsPage /></ProtectedPortal>} />
          <Route path="/authority/contractors" element={<ProtectedPortal roles={['AUTHORITY']}><ContractorsPage /></ProtectedPortal>} />
          <Route path="/authority/verification" element={<ProtectedPortal roles={['AUTHORITY']}><RepairVerificationQueuePage /></ProtectedPortal>} />
          <Route path="/authority/escalations" element={<ProtectedPortal roles={['AUTHORITY']}><EscalationCenterPage /></ProtectedPortal>} />
          <Route path="/authority/budget" element={<ProtectedPortal roles={['AUTHORITY']}><BudgetTrackerPage /></ProtectedPortal>} />
          <Route path="/authority/calendar" element={<ProtectedPortal roles={['AUTHORITY']}><MaintenanceCalendarPage /></ProtectedPortal>} />
          <Route path="/authority/copilot" element={<ProtectedPortal roles={['AUTHORITY']}><AICopilotPage /></ProtectedPortal>} />
          <Route path="/authority/analytics" element={<ProtectedPortal roles={['AUTHORITY']}><AnalyticsAndReportsPage /></ProtectedPortal>} />

          {/* Contractor Portal */}
          <Route path="/contractor" element={<ProtectedPortal roles={['CONTRACTOR', 'AUTHORITY']}><ContractorPortalPage section="dashboard" /></ProtectedPortal>} />
          <Route path="/contractor/orders" element={<ProtectedPortal roles={['CONTRACTOR', 'AUTHORITY']}><ContractorPortalPage section="orders" /></ProtectedPortal>} />
          <Route path="/contractor/progress" element={<ProtectedPortal roles={['CONTRACTOR', 'AUTHORITY']}><ContractorPortalPage section="progress" /></ProtectedPortal>} />
          <Route path="/contractor/upload" element={<ProtectedPortal roles={['CONTRACTOR', 'AUTHORITY']}><ContractorPortalPage section="upload" /></ProtectedPortal>} />
          <Route path="/contractor/warranties" element={<ProtectedPortal roles={['CONTRACTOR', 'AUTHORITY']}><ContractorPortalPage section="warranties" /></ProtectedPortal>} />
          <Route path="/contractor/scorecard" element={<ProtectedPortal roles={['CONTRACTOR', 'AUTHORITY']}><ContractorPortalPage section="scorecard" /></ProtectedPortal>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
