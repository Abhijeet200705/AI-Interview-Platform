import { useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { useNavigate } from 'react-router-dom';
import { getAdminOverview, getInterviewHistory } from '../api/interview';

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [interviews, setInterviews] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const historyResponse = await getInterviewHistory();
        if (active) setInterviews(historyResponse.data.interviews);

        if (user?.role === 'admin') {
          const overviewResponse = await getAdminOverview();
          if (active) setOverview(overviewResponse.data);
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Could not load dashboard data.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [user?.role]);

  const formatDate = (date) => new Date(date).toLocaleString();

  return (
    <div style={{ maxWidth: 900, margin: '48px auto', padding: '0 20px', textAlign: 'left' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div>
          <h2>Welcome, {user?.name}</h2>
          <p>{user?.email} · {user?.role}</p>
        </div>
        <button onClick={logout}>Logout</button>
      </header>

      <section style={{ marginTop: 28, padding: 20, border: '1px solid #ccc', borderRadius: 8 }}>
        <h3>Interview profile</h3>
        <p>Preferred role: {user?.preferredJobRole || 'Not set'}</p>
        <p>Experience: {user?.experience || 'Not set'}</p>
        <p>Skills: {user?.skills?.length ? user.skills.join(', ') : 'None added'}</p>
        <button onClick={() => navigate('/interview-select')} style={{ marginTop: 12 }}>
          Start an Interview
        </button>
      </section>

      {user?.role === 'admin' && (
        <section style={{ marginTop: 28 }}>
          <h3>Admin overview</h3>
          {overview ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
              <p>Students: {overview.userCount}</p>
              <p>Interviews: {overview.interviewCount}</p>
              <p>Completed: {overview.completedCount}</p>
              <p>
                Average evaluated score:{' '}
                {overview.averageScore == null ? 'No reports yet' : `${Math.round(overview.averageScore)} / 100`}
              </p>
            </div>
          ) : loading ? <p>Loading admin overview...</p> : null}
          <h4>Recent interviews</h4>
          {overview?.recentInterviews?.length ? (
            <ul>
              {overview.recentInterviews.map((interview) => (
                <li key={interview._id}>
                  {interview.user?.name || 'Deleted user'} — {interview.type} — {interview.status}
                  {interview.evaluation?.overallScore != null
                    ? ` — ${interview.evaluation.overallScore}/100`
                    : ''}
                  {` — ${interview.violations.length} integrity event(s)`}
                </li>
              ))}
            </ul>
          ) : <p>No interviews recorded yet.</p>}
        </section>
      )}

      <section style={{ marginTop: 28 }}>
        <h3>Interview history</h3>
        {error && <p role="alert" style={{ color: 'crimson' }}>{error}</p>}
        {loading ? <p>Loading your interviews...</p> : null}
        {!loading && !error && interviews.length === 0 && <p>No interviews yet. Start your first round above.</p>}
        {interviews.length > 0 && (
          <div style={{ display: 'grid', gap: 12 }}>
            {interviews.map((interview) => (
              <article
                key={interview._id}
                style={{ padding: 16, border: '1px solid #ccc', borderRadius: 8 }}
              >
                <strong>{interview.type} interview</strong>
                <p>Started: {formatDate(interview.startedAt)}</p>
                <p>
                  Status: {interview.status}
                  {interview.evaluation?.overallScore != null
                    ? ` · Score: ${interview.evaluation.overallScore}/100`
                    : ''}
                  {` · Integrity events: ${interview.violations.length}`}
                </p>
                {interview.status === 'completed' && (
                  <button onClick={() => navigate(`/interview/${interview._id}/report`)}>
                    View report
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default Dashboard;