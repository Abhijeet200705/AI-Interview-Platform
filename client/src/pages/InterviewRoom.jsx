import { useState, useEffect, useRef, useCallback } from "react";
import { useIntegrityMonitor } from "../hooks/useIntegrityMonitor";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { endInterviewAfterTimeout, startInterview, submitAnswer } from "../api/interview";
import CodingWorkspace from "../components/CodingWorkspace";

function InterviewRoom() {
  const { type } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const onboardingComplete = location.state?.onboardingComplete === true;

  const [interviewId, setInterviewId] = useState(null);
  const [question, setQuestion] = useState(null);
  const [codingProblem, setCodingProblem] = useState(null);
  const [aptitudeQuestion, setAptitudeQuestion] = useState(null);
  const [answerFeedback, setAnswerFeedback] = useState(null);
  const [difficulty, setDifficulty] = useState('easy');
  const [startedAt, setStartedAt] = useState(null);
  const [timeLimitSeconds, setTimeLimitSeconds] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState("loading"); // loading | in-progress | completed | error
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState("");
  const startRequestRef = useRef({ type: null, promise: null });
  const submissionRef = useRef(null);
  const timeoutRequestRef = useRef(false);

  const {
    supported: synthesisSupported,
    voices,
    isSpeaking,
    error: speechError,
    speak,
    cancel: cancelSpeech,
  } = useSpeechSynthesis();
  const {
    supported: recognitionSupported,
    listening,
    transcript,
    interimTranscript,
    error: recognitionError,
    start: startRecognition,
    stop: stopRecognition,
    reset: resetRecognition,
  } = useSpeechRecognition();

  const { violationCount, lastWarning, monitorError, isFullscreen, terminated } = useIntegrityMonitor(
    interviewId,
    status === "in-progress",
  );

  useEffect(() => {
    if (type !== 'coding' && type !== 'aptitude' && status === "in-progress" && question?.text && !muted) {
      speak(question.text, selectedVoiceURI);
    }
  }, [type, question?._id, question?.text, status, muted, selectedVoiceURI, speak]);

  useEffect(() => {
    if (!onboardingComplete) {
      navigate(`/interview/${type}/setup`, { replace: true });
      return undefined;
    }

    if (startRequestRef.current.type !== type) {
      startRequestRef.current = { type, promise: startInterview(type) };
    }

    let active = true;

    startRequestRef.current.promise
      .then((res) => {
        if (!active) return;
        setInterviewId(res.data.interviewId);
        setQuestion(res.data.question);
        setCodingProblem(res.data.codingProblem || null);
        setAptitudeQuestion(res.data.aptitudeQuestion || null);
        setDifficulty(res.data.difficulty || 'easy');
        setStartedAt(res.data.startedAt);
        setTimeLimitSeconds(res.data.timeLimitSeconds);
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
  }, [type, onboardingComplete, navigate]);

  const endForTimeout = useCallback(async () => {
    if (timeoutRequestRef.current || !interviewId) return;
    timeoutRequestRef.current = true;
    cancelSpeech();
    stopRecognition();
    setSubmitting(true);
    setError('');
    try {
      const response = await endInterviewAfterTimeout(interviewId);
      if (response.data.status === 'timed_out') {
        setStatus('timed_out');
      } else if (response.data.status === 'terminated_integrity') {
        setStatus('terminated_integrity');
      } else if (response.data.status === 'completed') {
        setStatus('completed');
      } else {
        setError('The server did not end the interview. Retry ending it or contact support.');
        timeoutRequestRef.current = false;
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not end the interview at the time limit.');
      timeoutRequestRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }, [interviewId, cancelSpeech, stopRecognition]);

  useEffect(() => {
    if (status !== 'in-progress' || terminated || !startedAt || !timeLimitSeconds) return undefined;
    const updateTimer = () => {
      const deadline = new Date(startedAt).getTime() + timeLimitSeconds * 1000;
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemainingSeconds(remaining);
      if (remaining === 0) endForTimeout();
    };
    updateTimer();
    const interval = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(interval);
  }, [status, terminated, startedAt, timeLimitSeconds, endForTimeout]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!answer.trim()) return;

    setSubmitting(true);
    setError("");
    setAnswerFeedback(null);
    cancelSpeech();
    stopRecognition();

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
      } else if (res.data.status === 'timed_out') {
        submissionRef.current = null;
        setStatus('timed_out');
      } else {
        submissionRef.current = null;
        setQuestion(res.data.question);
        setAptitudeQuestion(res.data.aptitudeQuestion || null);
        setAnswerFeedback(res.data.answerFeedback || null);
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

  if (terminated || status === 'terminated_integrity' || status === 'timed_out') {
    return (
      <div style={{ maxWidth: 700, margin: '60px auto' }}>
        <h2>{status === 'timed_out' ? 'Interview time limit reached' : 'Interview ended after integrity events'}</h2>
        <p>
          {status === 'timed_out'
            ? 'The configured interview time limit has elapsed.'
            : 'The configured integrity-event limit was reached. Events were recorded, but leaving the page was not prevented.'}
        </p>
        <button onClick={() => navigate(`/interview/${interviewId}/report`)}>View Report</button>
        <button onClick={() => navigate('/dashboard')} style={{ marginLeft: 12 }}>Back to Dashboard</button>
      </div>
    );
  }

  if (type === 'coding' && codingProblem) {
    return (
      <CodingWorkspace
        interviewId={interviewId}
        problem={codingProblem}
        difficulty={difficulty}
        remainingSeconds={remainingSeconds}
        isFullscreen={isFullscreen}
        violationCount={violationCount}
        lastWarning={lastWarning}
        monitorError={monitorError}
        timeoutError={error}
        onRetryTimeout={() => {
          timeoutRequestRef.current = false;
          endForTimeout();
        }}
        onComplete={() => setStatus('completed')}
      />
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

      {type !== 'aptitude' && <section className="voice-controls" aria-label="Voice interview controls">
        <p className="voice-status" aria-live="polite">
          AI Interviewer: {submitting ? "Thinking" : listening ? "Listening" : isSpeaking ? "Speaking" : "Ready"}
        </p>
        <div className={`voice-waveform${isSpeaking || listening ? " voice-waveform-active" : ""}`} aria-hidden="true">
          <span /><span /><span /><span /><span />
        </div>
        {synthesisSupported ? (
          <div className="voice-actions">
            <label htmlFor="interviewer-voice">Interviewer voice</label>
            <select
              id="interviewer-voice"
              value={selectedVoiceURI}
              onChange={(e) => setSelectedVoiceURI(e.target.value)}
            >
              <option value="">Default voice</option>
              {voices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
            <button type="button" onClick={() => {
              if (!muted) cancelSpeech();
              setMuted((value) => !value);
            }}>
              {muted ? "Unmute interviewer" : "Mute interviewer"}
            </button>
            <button type="button" onClick={() => speak(question?.text, selectedVoiceURI)} disabled={muted || !question?.text}>
              Replay question
            </button>
          </div>
        ) : <p>Speech playback is not supported in this browser; you can still read the questions.</p>}

        {recognitionSupported ? (
          <div className="voice-actions">
            <button
              type="button"
              onClick={() => {
                if (listening) {
                  stopRecognition();
                } else {
                  cancelSpeech();
                  startRecognition();
                }
              }}
            >
              {listening ? "Stop speaking" : "Answer by voice"}
            </button>
            {(transcript || interimTranscript) && (
              <p aria-live="polite">
                Transcript: {transcript} <span className="interim-transcript">{interimTranscript}</span>
              </p>
            )}
            {transcript && (
              <button type="button" onClick={() => {
                setAnswer(transcript);
                resetRecognition();
              }}>
                Use transcript
              </button>
            )}
          </div>
        ) : <p>Voice input is not supported in this browser; type your answer below.</p>}
        {speechError && <p role="alert" style={{ color: 'crimson' }}>{speechError}</p>}
        {recognitionError && <p role="alert" style={{ color: 'crimson' }}>{recognitionError}</p>}
      </section>}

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
      {remainingSeconds != null && (
        <p role="timer">
          Time remaining: {Math.floor(remainingSeconds / 60)}:{String(remainingSeconds % 60).padStart(2, '0')}
        </p>
      )}
      {remainingSeconds === 0 && error && (
        <button type="button" onClick={() => {
          timeoutRequestRef.current = false;
          endForTimeout();
        }}>
          Retry ending interview
        </button>
      )}
      {question?.isFollowUp && (
        <p style={{ fontStyle: "italic" }}>Follow-up question</p>
      )}
      {question?.isFallback && (
        <p role="status" style={{ fontStyle: "italic" }}>Standard fallback question</p>
      )}
      <p style={{ fontSize: "18px", marginTop: "16px" }}>{question?.text}</p>

      {type === 'aptitude' && answerFeedback && (
        <p role="status">
          {answerFeedback.correct ? 'Correct.' : `Not quite. Correct answer: ${answerFeedback.correctOption}.`}
          {' '}{answerFeedback.explanation}
        </p>
      )}
      <form onSubmit={handleSubmit} style={{ marginTop: "24px" }}>
        {type === 'aptitude' && aptitudeQuestion ? (
          <fieldset disabled={submitting} style={{ border: 0, padding: 0 }}>
            <legend>Select one answer</legend>
            {aptitudeQuestion.options.map((option, index) => (
              <label key={`${index}-${option}`} style={{ display: 'block', margin: '10px 0' }}>
                <input
                  type="radio"
                  name="aptitude-answer"
                  value={index}
                  checked={answer === String(index)}
                  onChange={(event) => setAnswer(event.target.value)}
                  required
                />
                {' '}{option}
              </label>
            ))}
          </fieldset>
        ) : (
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
        )}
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
