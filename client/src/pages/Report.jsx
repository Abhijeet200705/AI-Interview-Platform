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
    return <div style={{ maxWidth: 700, margin: '60px auto' }}>Generating your report...</div>;
  }

  if (reportResult.error) {
    return (
      <div style={{ maxWidth: 700, margin: '60px auto' }}>
        <p style={{ color: 'red' }}>{reportResult.error}</p>
        <button onClick={() => setRetryCount((count) => count + 1)}>Try again</button>
        <button onClick={() => navigate('/dashboard')}>Back to Dashboard</button>
      </div>
    );
  }

  const { interview } = reportResult;
  const { evaluation, questions, type, violations } = interview;

  return (
    <div style={{ maxWidth: 700, margin: '60px auto' }}>
      <h2>{type} Interview Report</h2>
      <p>Interview status: {interview.status.replaceAll('_', ' ')}</p>

      <h3>Overall Score: {evaluation.overallScore} / 100</h3>
      <p>{evaluation.summary}</p>

      {evaluation.criteria?.length > 0 && (
        <>
          <h4>Evaluation criteria</h4>
          <ul>
            {evaluation.criteria.map((criterion) => (
              <li key={criterion.name}>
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
              <li key={topic.name}>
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
        <section>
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
        <div key={q._id} style={{ borderTop: '1px solid #ccc', paddingTop: '8px', marginTop: '8px' }}>
          <p><strong>Q{i + 1}{q.isFollowUp ? ' (follow-up)' : ''}:</strong> {q.text}</p>
          <p><strong>Your answer:</strong> {q.answer || '(not answered)'}</p>
        </div>
      ))}

      <button onClick={() => navigate('/dashboard')} style={{ marginTop: '24px' }}>
        Back to Dashboard
      </button>
    </div>
  );
}

export default Report;