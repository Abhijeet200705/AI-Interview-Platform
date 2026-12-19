import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Landing from './pages/Landing';
import InterviewSelect from './pages/InterviewSelect';
import InterviewRoom from './pages/InterviewRoom';
import InterviewOnboarding from './pages/InterviewOnboarding';
import ProtectedRoute from './components/ProtectedRoute';
import Report from './pages/Report';
import SiteHeader from './components/SiteHeader';

function DocumentTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    const titles = {
      '/': 'AI Interview Platform',
      '/login': 'Log in | AI Interview Platform',
      '/register': 'Create account | AI Interview Platform',
      '/dashboard': 'Dashboard | AI Interview Platform',
      '/interview-select': 'Choose an interview | AI Interview Platform',
    };
    const reportMatch = pathname.match(/^\/interview\/[^/]+\/report$/);
    const setupMatch = pathname.match(/^\/interview\/([^/]+)\/setup$/);
    const interviewMatch = pathname.match(/^\/interview\/([^/]+)$/);
    document.title = titles[pathname] ||
      (reportMatch ? 'Interview report | AI Interview Platform' :
        setupMatch ? `${setupMatch[1]} interview setup | AI Interview Platform` :
          interviewMatch ? `${interviewMatch[1]} interview | AI Interview Platform` :
            'AI Interview Platform');
  }, [pathname]);

  return null;
}

function App() {
  return (
    <div className="app-shell">
      <DocumentTitle />
      <SiteHeader />
      <main className="site-main">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/interview-select"
            element={
              <ProtectedRoute>
                <InterviewSelect />
              </ProtectedRoute>
            }
          />
          <Route
            path="/interview/:type/setup"
            element={
              <ProtectedRoute>
                <InterviewOnboarding />
              </ProtectedRoute>
            }
          />
          <Route
            path="/interview/:type"
            element={
              <ProtectedRoute>
                <InterviewRoom />
              </ProtectedRoute>
            }
          />
          <Route
            path="/interview/:interviewId/report"
            element={
              <ProtectedRoute>
                <Report />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;