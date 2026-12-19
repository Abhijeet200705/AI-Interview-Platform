import { useState, useEffect, useRef } from "react";
import { useIntegrityMonitor } from "../hooks/useIntegrityMonitor";
import { useParams, useNavigate } from "react-router-dom";
import { startInterview, submitAnswer } from "../api/interview";

function InterviewRoom() {
  const { type } = useParams();
  const navigate = useNavigate();

  const [interviewId, setInterviewId] = useState(null);
  const [question, setQuestion] = useState(null);
  const [difficulty, setDifficulty] = useState('easy');
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState("loading"); // loading | in-progress | completed | error
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const startRequestRef = useRef({ type: null, promise: null });
  const submissionRef = useRef(null);

  const { violationCount, lastWarning, monitorError, isFullscreen } = useIntegrityMonitor(
    interviewId,
    status === "in-progress",
  );

  useEffect(() => {
    if (startRequestRef.current.type !== type) {
      startRequestRef.current = { type, promise: startInterview(type) };
    }

    let active = true;

    startRequestRef.current.promise
      .then((res) => {
        if (!active) return;
        setInterviewId(res.data.interviewId);
        setQuestion(res.data.question);
        setDifficulty(res.data.difficulty || 'easy');
        setWarning(res.data.warning || "");
        setStatus("in-progress");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || "Failed to start interview");
        setStatus("error");
      });

    return () => {
      active = false;
    };
  }, [type]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!answer.trim()) return;

    setSubmitting(true);
    setError("");

    try {
      const currentAnswer = answer.trim();
      if (
        !submissionRef.current ||
        submissionRef.current.questionId !== question?._id ||
        submissionRef.current.answer !== currentAnswer
      ) {
        submissionRef.current = {
          questionId: question?._id,
          answer: currentAnswer,
          requestId: createRequestId(),
        };
      }

      const res = await submitAnswer(
        interviewId,
        question?._id,
        currentAnswer,
        submissionRef.current.requestId,
      );
      if (res.data.status === "completed") {
        submissionRef.current = null;
        setDifficulty(res.data.difficulty || difficulty);
        setStatus("completed");
      } else {
        submissionRef.current = null;
        setQuestion(res.data.question);
        setDifficulty(res.data.difficulty || difficulty);
        setWarning(res.data.warning || "");
        setAnswer("");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit answer");
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "loading") {
    return (
      <div style={{ maxWidth: 700, margin: "60px auto" }}>
        Starting your {type} interview...
      </div>
    );
  }

  if (status === "error") {
    return (
      <div style={{ maxWidth: 700, margin: "60px auto" }}>
        <p style={{ color: "red" }}>{error}</p>
        <button onClick={() => navigate("/interview-select")}>Back</button>
      </div>
    );
  }

  if (status === 'completed') {
    return (
      <div style={{ maxWidth: 700, margin: '60px auto' }}>
        <h2>Interview Completed</h2>
        <p>Your {type} round has ended. Thanks for completing it.</p>
        <button onClick={() => navigate(`/interview/${interviewId}/report`)}>View Report</button>
        <button onClick={() => navigate('/dashboard')} style={{ marginLeft: '12px' }}>
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 700, margin: "60px auto" }}>
      {violationCount > 0 && (
        <div
          style={{
            background: "#fee",
            border: "1px solid red",
            padding: "8px",
            marginBottom: "16px",
          }}
        >
          ⚠️ {lastWarning} (Violations: {violationCount})
        </div>
      )}
      {monitorError && <p role="alert" style={{ color: 'red', marginBottom: 16 }}>{monitorError}</p>}
      {warning && <p role="status" style={{ color: '#8a5a00' }}>{warning}</p>}

      {!isFullscreen && (
        <button
          onClick={() => {
            document.documentElement.requestFullscreen().catch(() => {
              setError('Fullscreen mode could not be enabled in this browser.');
            });
          }}
          style={{ marginBottom: "16px" }}
        >
          Enter Fullscreen Mode
        </button>
      )}
      <h2>{type} Interview</h2>
      <p>Difficulty: {difficulty}</p>
      {question?.isFollowUp && (
        <p style={{ fontStyle: "italic" }}>Follow-up question</p>
      )}
      {question?.isFallback && (
        <p role="status" style={{ fontStyle: "italic" }}>Standard fallback question</p>
      )}
      <p style={{ fontSize: "18px", marginTop: "16px" }}>{question?.text}</p>

      <form onSubmit={handleSubmit} style={{ marginTop: "24px" }}>
        <textarea
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          rows={6}
          maxLength={5000}
          style={{ width: "100%" }}
          placeholder="Type your answer here..."
          disabled={submitting}
          required
        />
        {error && <p style={{ color: "red" }}>{error}</p>}
        <button
          type="submit"
          disabled={submitting || !answer.trim()}
          style={{ marginTop: "12px" }}
        >
          {submitting ? "Submitting..." : "Submit Answer"}
        </button>
      </form>
    </div>
  );
}

function createRequestId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : ((random & 0x3) | 0x8);
    return value.toString(16);
  });
}

export default InterviewRoom;
