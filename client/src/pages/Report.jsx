import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getReport } from '../api/interview';

function Report() {
  const { interviewId } = useParams();
  const navigate = useNavigate();

  const [reportResult, setReportResult] = useState({ key: null, interview: null, error: '' });
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${interviewId}:${retryCount}`;

  useEffect(() => {
    let active = true;

    async function fetchReport() {
      try {
        const res = await getReport(interviewId);
        if (active) {
          setReportResult({ key: requestKey, interview: res.data.interview, error: '' });
        }
      } catch (err) {
        if (active) {
          setReportResult({
            key: requestKey,
            interview: null,
            error: err.response?.data?.message || 'Failed to load report',
          });
        }
      }
    }
    fetchReport();
    return () => {
      active = false;
    };
  }, [interviewId, requestKey]);

  if (reportResult.key !== requestKey) {
    return (
      <div className="page-container loading-panel" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <span>Preparing your interview report…</span>
      </div>
    );
  }

  if (reportResult.error) {
    return (
      <div className="page-container error-panel">
        <span className="eyebrow">REPORT UNAVAILABLE</span>
        <h1>We couldn’t load this report.</h1>
        <p role="alert">{reportResult.error}</p>
        <div className="form-actions">
          <button className="button" onClick={() => setRetryCount((count) => count + 1)}>Try again</button>
          <button className="button button-secondary" onClick={() => navigate('/dashboard')}>Back to Dashboard</button>
        </div>
      </div>
    );
  }

  const { interview } = reportResult;
  const { evaluation, questions, type, violations } = interview;

  return (
    <div className="page-container report-page">
      <span className="eyebrow">YOUR INTERVIEW REVIEW</span>
      <h2>{type} Interview Report</h2>
      <p><span className="status-badge">{interview.status.replaceAll('_', ' ')}</span></p>

      <div className="report-score-card">
        <span className="eyebrow">OVERALL SCORE</span>
        <strong>{evaluation.overallScore}<span> / 100</span></strong>
        <p>{evaluation.summary}</p>
      </div>

      {evaluation.criteria?.length > 0 && (
        <>
          <h4>Evaluation criteria</h4>
          <ul>
            {evaluation.criteria.map((criterion) => (
              <li className="report-list-item" key={criterion.name}>
                <strong>{criterion.name}: {criterion.score}/100</strong> — {criterion.feedback}
              </li>
            ))}
          </ul>
        </>
      )}

      {evaluation.topics?.length > 0 && (
        <>
          <h4>Topic-wise performance</h4>
          <ul>
            {evaluation.topics.map((topic) => (
              <li className="report-list-item" key={topic.name}>
                <strong>{topic.name}: {topic.score}/100</strong> — {topic.feedback}
              </li>
            ))}
          </ul>
        </>
      )}

      <h4>Strengths</h4>
      <ul>
        {evaluation.strengths.map((s, i) => <li key={i}>{s}</li>)}
      </ul>

      <h4>Areas for Improvement</h4>
      <ul>
        {evaluation.improvements.map((s, i) => <li key={i}>{s}</li>)}
      </ul>

      {violations?.length > 0 && (
        <section className="integrity-timeline">
          <h4>Integrity event timeline</h4>
          <p style={{ color: '#a60' }}>
            {violations.length} integrity event(s) were detected and recorded. These events do not prevent leaving the interview.
          </p>
          <ol>
            {violations.map((violation) => (
              <li key={violation._id}>
                {violation.type.replaceAll('_', ' ')} — {new Date(violation.timestamp).toLocaleString()}
              </li>
            ))}
          </ol>
        </section>
      )}

      <h4>Questions & Answers</h4>
      {questions.map((q, i) => (
        <div className="qa-card" key={q._id}>
          <p><strong>Q{i + 1}{q.isFollowUp ? ' (follow-up)' : ''}:</strong> {q.text}</p>
          <p><strong>Your answer:</strong> {q.answer || '(not answered)'}</p>
        </div>
      ))}

      <button className="button button-secondary" onClick={() => navigate('/dashboard')} style={{ marginTop: '24px' }}>
        Back to Dashboard
      </button>
    </div>
  );
}

export default Report;