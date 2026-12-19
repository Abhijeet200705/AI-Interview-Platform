import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import {
  getAdminOverview,
  getInterviewHistory,
  updateProfile,
  uploadResume,
} from '../api/interview';

const interviewActions = [
  {
    type: 'technical',
    title: 'Technical Interview',
    description: 'Explore role-specific concepts and explain your technical decisions.',
    icon: '</>',
  },
  {
    type: 'hr',
    title: 'HR Interview',
    description: 'Practice behavioral questions and communicate your experience.',
    icon: '✳',
  },
  {
    type: 'aptitude',
    title: 'Aptitude Round',
    description: 'Try a focused set of logic and quantitative questions.',
    icon: '∑',
  },
  {
    type: 'coding',
    title: 'Coding Round',
    description: 'Solve a coding problem and explain your approach.',
    icon: '{ }',
  },
];

function Dashboard() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const [interviews, setInterviews] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [resumeFile, setResumeFile] = useState(null);
  const [resumeUploading, setResumeUploading] = useState(false);
  const [resumeError, setResumeError] = useState('');
  const [resumeMessage, setResumeMessage] = useState('');
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [profileDraft, setProfileDraft] = useState(() => ({
    name: user?.name || '',
    preferredJobRole: user?.preferredJobRole || '',
    experience: user?.experience || '',
    skills: user?.skills?.join(', ') || '',
  }));
  const resumeInputRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError('');
      try {
        const historyResponse = await getInterviewHistory();
        if (active) setInterviews(historyResponse.data.interviews);

        if (user?.role === 'admin') {
          const overviewResponse = await getAdminOverview();
          if (active) setOverview(overviewResponse.data);
        }
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Could not load your dashboard. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [user?.role, reloadKey]);

  useEffect(() => {
    if (profileEditing) {
      document.getElementById('profile')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [profileEditing]);

  const formatDate = (date) => new Date(date).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const startInterview = (type) => navigate(`/interview/${type}/setup`);

  const handleProfileChange = (event) => {
    setProfileDraft((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setProfileError('');
    setProfileMessage('');

    const skills = profileDraft.skills.split(',').map((skill) => skill.trim()).filter(Boolean);
    if (!profileDraft.name.trim()) {
      setProfileError('Please enter your name.');
      return;
    }
    if (skills.length > 30) {
      setProfileError('Please enter no more than 30 skills.');
      return;
    }
    if (skills.some((skill) => skill.length > 100)) {
      setProfileError('Each skill must be 100 characters or fewer.');
      return;
    }

    setProfileSaving(true);
    try {
      const response = await updateProfile({
        name: profileDraft.name.trim(),
        preferredJobRole: profileDraft.preferredJobRole.trim(),
        experience: profileDraft.experience.trim(),
        skills,
      });
      updateUser(response.data.user);
      setProfileEditing(false);
      setProfileMessage('Your profile has been updated.');
    } catch (requestError) {
      setProfileError(requestError.response?.data?.message || 'Could not save your profile. Please try again.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleResumeUpload = async (event) => {
    event.preventDefault();
    if (!resumeFile) {
      setResumeError('Choose a PDF resume first.');
      return;
    }

    setResumeUploading(true);
    setResumeError('');
    setResumeMessage('');
    const formData = new FormData();
    formData.append('resume', resumeFile);

    try {
      const response = await uploadResume(formData);
      updateUser({ resumeSummary: response.data.resumeSummary });
      setResumeFile(null);
      if (resumeInputRef.current) resumeInputRef.current.value = '';
      setResumeMessage(
        response.data.textTruncated
          ? 'Resume analyzed. The extracted text was shortened to fit the analysis limit.'
          : 'Resume analyzed and saved to your profile.',
      );
    } catch (requestError) {
      setResumeError(requestError.response?.data?.message || 'Resume upload failed. Try again.');
    } finally {
      setResumeUploading(false);
    }
  };

  return (
    <div className="dashboard-page page-container">
      <section className="dashboard-welcome">
        <div>
          <span className="eyebrow">YOUR PRACTICE SPACE</span>
          <h1>Welcome back, {user?.name || 'there'}.</h1>
          <p>Every practice round is a chance to get more confident.</p>
        </div>
        <div className="profile-summary" aria-label="Profile summary">
          <span>{user?.preferredJobRole || 'Add your target role'}</span>
          <span>{user?.experience || 'Experience not set'}</span>
          <span>{user?.skills?.length ? `${user.skills.length} skills` : 'No skills added'}</span>
        </div>
      </section>

      {error && (
        <div className="notice notice-error" role="alert">
          <span>{error}</span>
          <button type="button" className="button-text" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>
        </div>
      )}

      <section className="dashboard-section" aria-labelledby="actions-title">
        <div className="section-title-row">
          <div>
            <span className="eyebrow">PICK UP WHERE YOU WANT</span>
            <h2 id="actions-title">What would you like to do?</h2>
          </div>
          <span className="section-caption">Choose a round or explore your progress.</span>
        </div>
        <div className="action-grid">
          {interviewActions.map((action) => (
            <button
              type="button"
              className="action-card"
              key={action.type}
              onClick={() => startInterview(action.type)}
            >
              <span className="action-icon" aria-hidden="true">{action.icon}</span>
              <span className="action-card-title">{action.title}</span>
              <span className="action-card-description">{action.description}</span>
              <span className="action-card-link">Start round <span aria-hidden="true">→</span></span>
            </button>
          ))}
          <Link className="action-card" to="/dashboard#reports">
            <span className="action-icon" aria-hidden="true">▤</span>
            <span className="action-card-title">View My Reports</span>
            <span className="action-card-description">Revisit completed rounds and review feedback.</span>
            <span className="action-card-link">See reports <span aria-hidden="true">→</span></span>
          </Link>
          <button
            type="button"
            className="action-card"
            onClick={() => setProfileEditing(true)}
          >
            <span className="action-icon" aria-hidden="true">◉</span>
            <span className="action-card-title">Edit Profile</span>
            <span className="action-card-description">Keep your role, skills, and experience up to date.</span>
            <span className="action-card-link">Update profile <span aria-hidden="true">→</span></span>
          </button>
        </div>
      </section>

      <section className="dashboard-section" id="reports" aria-labelledby="reports-title">
        <div className="section-title-row">
          <div>
            <span className="eyebrow">YOUR PROGRESS</span>
            <h2 id="reports-title">Recent interview history</h2>
          </div>
          <span className="section-caption">{interviews.length} {interviews.length === 1 ? 'round' : 'rounds'}</span>
        </div>

        {loading ? (
          <div className="loading-panel" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <span>Loading your recent interviews…</span>
          </div>
        ) : !interviews.length ? (
          <div className="empty-state">
            <span className="empty-state-icon" aria-hidden="true">✦</span>
            <h3>Your next step starts with one practice round.</h3>
            <p>Your interview reports and scores will appear here after you complete a round.</p>
            <button type="button" className="button" onClick={() => startInterview('technical')}>
              Start a technical interview
            </button>
          </div>
        ) : (
          <div className="history-list">
            {interviews.slice(0, 6).map((interview) => {
              const isFinished = ['completed', 'terminated_integrity', 'timed_out'].includes(interview.status);
              return (
                <article className="history-card" key={interview._id}>
                  <div className="history-icon" aria-hidden="true">
                    {interview.type === 'coding' ? '{ }' : interview.type === 'aptitude' ? '∑' : '✳'}
                  </div>
                  <div className="history-main">
                    <h3>{interview.type} {interview.type === 'aptitude' ? 'round' : 'interview'}</h3>
                    <p>{formatDate(interview.startedAt)}</p>
                  </div>
                  <span className={`status-badge status-${interview.status.replaceAll('_', '-')}`}>
                    {interview.status.replaceAll('_', ' ')}
                  </span>
                  {interview.evaluation?.overallScore != null && (
                    <strong className="history-score">{interview.evaluation.overallScore}<span>/100</span></strong>
                  )}
                  {isFinished && (
                    <Link className="button button-outline button-small" to={`/interview/${interview._id}/report`}>
                      View report
                    </Link>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="dashboard-section profile-section" id="profile" aria-labelledby="profile-title">
        <div className="section-title-row">
          <div>
            <span className="eyebrow">MAKE PRACTICE PERSONAL</span>
            <h2 id="profile-title">Your profile</h2>
          </div>
          {!profileEditing && (
            <button type="button" className="button button-outline" onClick={() => setProfileEditing(true)}>
              Edit profile
            </button>
          )}
        </div>

        {profileMessage && <p className="notice notice-success" role="status">{profileMessage}</p>}
        {profileEditing ? (
          <form className="profile-form" onSubmit={handleProfileSave}>
            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="profile-name">Name</label>
                <input id="profile-name" name="name" value={profileDraft.name} onChange={handleProfileChange} maxLength={100} required />
              </div>
              <div className="form-field">
                <label htmlFor="profile-role">Preferred job role</label>
                <input id="profile-role" name="preferredJobRole" value={profileDraft.preferredJobRole} onChange={handleProfileChange} maxLength={100} placeholder="e.g. Software Engineer Intern" />
              </div>
              <div className="form-field">
                <label htmlFor="profile-experience">Experience</label>
                <input id="profile-experience" name="experience" value={profileDraft.experience} onChange={handleProfileChange} maxLength={500} placeholder="e.g. 6 months internship in MERN" />
              </div>
              <div className="form-field">
                <label htmlFor="profile-skills">Skills (comma separated)</label>
                <input id="profile-skills" name="skills" value={profileDraft.skills} onChange={handleProfileChange} placeholder="React, Node.js, MongoDB" />
              </div>
            </div>
            {profileError && <p className="form-error" role="alert">{profileError}</p>}
            <div className="form-actions">
              <button type="submit" className="button" disabled={profileSaving}>
                {profileSaving ? 'Saving profile…' : 'Save changes'}
              </button>
              <button type="button" className="button button-secondary" onClick={() => {
                setProfileDraft({
                  name: user?.name || '',
                  preferredJobRole: user?.preferredJobRole || '',
                  experience: user?.experience || '',
                  skills: user?.skills?.join(', ') || '',
                });
                setProfileEditing(false);
                setProfileError('');
              }} disabled={profileSaving}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="profile-details">
            <div><span className="detail-label">Email</span><strong>{user?.email}</strong></div>
            <div><span className="detail-label">Preferred role</span><strong>{user?.preferredJobRole || 'Not set'}</strong></div>
            <div><span className="detail-label">Experience</span><strong>{user?.experience || 'Not set'}</strong></div>
            <div>
              <span className="detail-label">Skills</span>
              <div className="badge-list">
                {user?.skills?.length
                  ? user.skills.map((skill) => <span className="skill-badge" key={skill}>{skill}</span>)
                  : <span className="muted-copy">No skills added yet</span>}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="dashboard-section resume-section" aria-labelledby="resume-title">
        <div>
          <span className="eyebrow">OPTIONAL PERSONALIZATION</span>
          <h2 id="resume-title">Resume analysis</h2>
          <p>Upload a PDF (5 MB maximum) to tailor interview questions to your experience.</p>
          <p className="resume-status">
            {user?.resumeSummary
              ? `Resume analyzed · ${user.resumeSummary.projects?.length || 0} projects detected`
              : 'No resume analyzed yet. You can still practice without one.'}
          </p>
        </div>
        <form className="resume-form" onSubmit={handleResumeUpload}>
          <div className="form-field">
            <label htmlFor="resume-upload">Resume PDF</label>
            <input
              id="resume-upload"
              ref={resumeInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={(event) => setResumeFile(event.target.files?.[0] || null)}
              disabled={resumeUploading}
            />
          </div>
          {resumeError && <p className="form-error" role="alert">{resumeError}</p>}
          {resumeMessage && <p className="form-success" role="status">{resumeMessage}</p>}
          <button type="submit" className="button button-outline" disabled={resumeUploading || !resumeFile}>
            {resumeUploading ? 'Analyzing resume…' : 'Upload and analyze'}
          </button>
        </form>
      </section>

      {user?.role === 'admin' && (
        <section className="dashboard-section admin-section" aria-labelledby="admin-title">
          <div className="section-title-row">
            <div>
              <span className="eyebrow">PLATFORM ACTIVITY</span>
              <h2 id="admin-title">Admin Overview</h2>
            </div>
          </div>
          {overview ? (
            <>
              <div className="admin-stats">
                <article className="stat-card"><span>Students</span><strong>{overview.userCount}</strong></article>
                <article className="stat-card"><span>Interviews</span><strong>{overview.interviewCount}</strong></article>
                <article className="stat-card"><span>Completed</span><strong>{overview.completedCount}</strong></article>
                <article className="stat-card"><span>Average score</span><strong>{overview.averageScore == null ? '—' : `${Math.round(overview.averageScore)}/100`}</strong></article>
              </div>
              <h3 className="admin-subtitle">Recent interviews</h3>
              {overview.recentInterviews?.length ? (
                <div className="admin-interviews">
                  {overview.recentInterviews.map((interview) => (
                    <article className="admin-interview-card" key={interview._id}>
                      <div>
                        <strong>{interview.user?.name || 'Deleted user'}</strong>
                        <p>{interview.type} · {interview.status.replaceAll('_', ' ')} · {formatDate(interview.startedAt)}</p>
                      </div>
                      <span className="admin-score">
                        {interview.evaluation?.overallScore == null ? 'Not scored' : `${interview.evaluation.overallScore}/100`}
                      </span>
                      <span className="muted-copy">{interview.violations.length} integrity event(s)</span>
                    </article>
                  ))}
                </div>
              ) : <p className="muted-copy">No interviews recorded yet.</p>}
            </>
          ) : loading ? (
            <div className="loading-panel" role="status"><span className="spinner" aria-hidden="true" />Loading admin overview…</div>
          ) : null}
        </section>
      )}
    </div>
  );
}

export default Dashboard;
