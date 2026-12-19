import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import InterviewSelect from './pages/InterviewSelect';
import InterviewRoom from './pages/InterviewRoom';
import InterviewOnboarding from './pages/InterviewOnboarding';
import ProtectedRoute from './components/ProtectedRoute';
import Report from './pages/Report';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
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
    </Routes>
  );
}

export default App;