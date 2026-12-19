import { useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { submitCodingSolution } from '../api/interview';

const languages = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'cpp', label: 'C++' },
];

function createRequestId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : ((random & 0x3) | 0x8);
    return value.toString(16);
  });
}

function CodingWorkspace({
  interviewId,
  problem,
  difficulty,
  remainingSeconds,
  isFullscreen,
  violationCount,
  lastWarning,
  monitorError,
  timeoutError,
  onRetryTimeout,
  onComplete,
}) {
  const [language, setLanguage] = useState('javascript');
  const [code, setCode] = useState('// Write your solution here\n');
  const [explanation, setExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const submissionRef = useRef(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!code.trim() || !explanation.trim()) return;

    setSubmitting(true);
    setError('');
    const payload = { language, code: code.trim(), explanation: explanation.trim() };
    const payloadKey = JSON.stringify(payload);
    if (!submissionRef.current || submissionRef.current.payloadKey !== payloadKey) {
      submissionRef.current = { payloadKey, requestId: createRequestId() };
    }

    try {
      const response = await submitCodingSolution(
        interviewId,
        { ...payload, requestId: submissionRef.current.requestId },
      );
      if (response.data.status === 'completed') onComplete();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to submit your solution.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-container coding-workspace" style={{ maxWidth: 1000, margin: '40px auto', padding: '0 16px' }}>
      {violationCount > 0 && (
        <p role="status" style={{ background: '#fee', border: '1px solid red', padding: 8 }}>
          {lastWarning} (Violations: {violationCount})
        </p>
      )}
      {monitorError && <p role="alert" style={{ color: 'red' }}>{monitorError}</p>}
      {!isFullscreen && (
        <button
          type="button"
          onClick={() => document.documentElement.requestFullscreen().catch(() => {
            setError('Fullscreen mode could not be enabled in this browser.');
          })}
        >
          Enter Fullscreen Mode
        </button>
      )}
      <h2>Coding Interview</h2>
      <p>Difficulty: {difficulty}</p>
      {remainingSeconds != null && (
        <p role="timer">
          Time remaining: {Math.floor(remainingSeconds / 60)}:{String(remainingSeconds % 60).padStart(2, '0')}
        </p>
      )}
      {remainingSeconds === 0 && timeoutError && (
        <div>
          <p role="alert">{timeoutError}</p>
          <button type="button" onClick={onRetryTimeout}>Retry ending interview</button>
        </div>
      )}

      <section aria-labelledby="coding-problem-title">
        <h3 id="coding-problem-title">{problem.title}</h3>
        <p style={{ whiteSpace: 'pre-wrap' }}>{problem.statement}</p>
        {problem.constraints.length > 0 && (
          <>
            <h4>Constraints</h4>
            <ul>{problem.constraints.map((constraint, index) => <li key={`${index}-${constraint}`}>{constraint}</li>)}</ul>
          </>
        )}
        {problem.examples.map((example, index) => (
          <section key={`${index}-${example.input}`} style={{ margin: '16px 0' }}>
            <h4>Example {index + 1}</h4>
            <p><strong>Input:</strong> <code>{example.input}</code></p>
            <p><strong>Output:</strong> <code>{example.output}</code></p>
            <p>{example.explanation}</p>
          </section>
        ))}
      </section>

      <form onSubmit={handleSubmit}>
        <label htmlFor="coding-language">Language</label>
        <select
          id="coding-language"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          disabled={submitting}
        >
          {languages.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <div style={{ marginTop: 12, border: '1px solid #555' }}>
          <Editor
            height="360px"
            language={language}
            theme="vs-dark"
            value={code}
            onChange={(value) => setCode((value || '').slice(0, 20000))}
            options={{
              minimap: { enabled: false },
              readOnly: submitting,
              scrollBeyondLastLine: false,
              wordWrap: 'on',
            }}
          />
        </div>
        <p>{code.length}/20,000 characters</p>
        <label htmlFor="coding-explanation">Explain your approach</label>
        <textarea
          id="coding-explanation"
          value={explanation}
          onChange={(event) => setExplanation(event.target.value.slice(0, 3000))}
          maxLength={3000}
          rows={4}
          disabled={submitting}
          required
          style={{ display: 'block', width: '100%', marginTop: 8 }}
          placeholder="Describe your approach, complexity, and important edge cases."
        />
        {error && <p role="alert" style={{ color: 'red' }}>{error}</p>}
        <button
          type="submit"
          disabled={submitting || !code.trim() || !explanation.trim()}
          style={{ marginTop: 12 }}
        >
          {submitting ? 'Reviewing solution...' : 'Submit solution'}
        </button>
        <p>Solutions are reviewed by AI reasoning only; candidate code is not executed.</p>
      </form>
    </div>
  );
}

export default CodingWorkspace;
