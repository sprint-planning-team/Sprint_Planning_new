import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth, roleHomePath } from './context/AuthContext';
import { SyncProvider } from './context/SyncContext';
import { Spinner } from './components/ui';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import CompanyHeadDashboard from './pages/CompanyHeadDashboard';
import TeamLeaderDashboard from './pages/TeamLeaderDashboard';
import TeamLeadProjectDetailsPage from './pages/TeamLeadProjectDetailsPage';
import TeamMembersPage from './pages/TeamMembersPage';
import CreateProjectWizard from './pages/CreateProjectWizard';
import EmployeeDashboard from './pages/EmployeeDashboard';
import EmployeeUpdateSheet from './pages/EmployeeUpdateSheet';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F1E7E1]">
        <Spinner label="Verifying session..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={roleHomePath(user.role)} replace />;
  }
  return children;
}

function FallbackRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F1E7E1]">
        <Spinner label="Loading SprintIQ..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/" replace />;
  return <Navigate to={roleHomePath(user.role)} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SyncProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/home" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />

            {/* Company Head Routes */}
            <Route
              path="/company"
              element={
                <ProtectedRoute allowedRoles={['COMPANY_HEAD']}>
                  <CompanyHeadDashboard section="overview" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/company/projects"
              element={
                <ProtectedRoute allowedRoles={['COMPANY_HEAD']}>
                  <CompanyHeadDashboard section="projects" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/company/teams"
              element={
                <ProtectedRoute allowedRoles={['COMPANY_HEAD']}>
                  <CompanyHeadDashboard section="teams" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/company/people"
              element={
                <ProtectedRoute allowedRoles={['COMPANY_HEAD']}>
                  <CompanyHeadDashboard section="organization" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/company/organization"
              element={
                <ProtectedRoute allowedRoles={['COMPANY_HEAD']}>
                  <CompanyHeadDashboard section="organization" />
                </ProtectedRoute>
              }
            />

            {/* Team Leader Routes */}
            <Route
              path="/leader"
              element={
                <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
                  <TeamLeaderDashboard section="overview" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leader/projects"
              element={
                <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
                  <TeamLeaderDashboard section="projects" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leader/projects/new"
              element={
                <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
                  <CreateProjectWizard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leader/projects/:projectId/plan"
              element={
                <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
                  <CreateProjectWizard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leader/projects/:projectId"
              element={
                <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
                  <TeamLeadProjectDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leader/members"
              element={
                <ProtectedRoute allowedRoles={['TEAM_LEADER']}>
                  <TeamMembersPage />
                </ProtectedRoute>
              }
            />

            {/* Employee Routes */}
            <Route
              path="/employee"
              element={
                <ProtectedRoute allowedRoles={['EMPLOYEE']}>
                  <EmployeeDashboard section="workspace" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employee/history"
              element={
                <ProtectedRoute allowedRoles={['EMPLOYEE']}>
                  <EmployeeDashboard section="history" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employee/update/:projectId"
              element={
                <ProtectedRoute allowedRoles={['EMPLOYEE']}>
                  <EmployeeUpdateSheet />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<FallbackRedirect />} />
          </Routes>
        </SyncProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
