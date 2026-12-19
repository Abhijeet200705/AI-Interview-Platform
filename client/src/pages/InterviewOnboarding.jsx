import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

const STEPS = ['Consent and rules', 'Microphone check', 'Camera and lighting', 'Fullscreen and start'];

function stopTracks(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function InterviewOnboarding() {
  const { type } = useParams();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [microphoneConsent, setMicrophoneConsent] = useState(false);
  const [cameraConsent, setCameraConsent] = useState(false);
  const [microphoneStream, setMicrophoneStream] = useState(null);
  const [cameraStream, setCameraStream] = useState(null);
  const [microphoneLevel, setMicrophoneLevel] = useState(0);
  const [brightness, setBrightness] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const [checkingDevice, setCheckingDevice] = useState(false);
  const [error, setError] = useState('');
  const videoRef = useRef(null);

  useEffect(() => {
    if (!microphoneStream) return undefined;
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      return () => stopTracks(microphoneStream);
    }

    const audioContext = new AudioContextConstructor();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    const source = audioContext.createMediaStreamSource(microphoneStream);
    source.connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    let animationFrame;

    const updateLevel = () => {
      analyser.getByteTimeDomainData(data);
      const amplitude = Math.sqrt(data.reduce((sum, value) => {
        const normalized = (value - 128) / 128;
        return sum + normalized * normalized;
      }, 0) / data.length);
      setMicrophoneLevel(Math.min(100, Math.round(amplitude * 240)));
      animationFrame = window.requestAnimationFrame(updateLevel);
    };
    updateLevel();

    return () => {
      window.cancelAnimationFrame(animationFrame);
      source.disconnect();
      stopTracks(microphoneStream);
      audioContext.close();
    };
  }, [microphoneStream]);

  useEffect(() => {
    if (!cameraStream || !videoRef.current) return undefined;
    const video = videoRef.current;
    video.srcObject = cameraStream;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 18;
    const context = canvas.getContext('2d');

    const measureBrightness = () => {
      if (!context || !video.videoWidth || !video.videoHeight) return;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let total = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        total += (pixels[index] * 0.299) + (pixels[index + 1] * 0.587) + (pixels[index + 2] * 0.114);
      }
      setBrightness(Math.round(total / (pixels.length / 4)));
    };

    const interval = window.setInterval(measureBrightness, 500);
    return () => {
      window.clearInterval(interval);
      video.srcObject = null;
      stopTracks(cameraStream);
    };
  }, [cameraStream]);

  useEffect(() => {
    const handleFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const runMicrophoneCheck = async () => {
    if (!microphoneConsent) return;
    setCheckingDevice(true);
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone access is not available in this browser.');
      }
      if (!window.AudioContext && !window.webkitAudioContext) {
        throw new Error('Live microphone levels are not supported in this browser.');
      }
      setMicrophoneStream(await navigator.mediaDevices.getUserMedia({ audio: true }));
    } catch (err) {
      setError(err.message || 'Microphone access was not granted.');
    } finally {
      setCheckingDevice(false);
    }
  };

  const runCameraCheck = async () => {
    if (!cameraConsent) return;
    setCheckingDevice(true);
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not available in this browser.');
      }
      setCameraStream(await navigator.mediaDevices.getUserMedia({ video: true }));
    } catch (err) {
      setError(err.message || 'Camera access was not granted.');
    } finally {
      setCheckingDevice(false);
    }
  };

  const continueToNextStep = () => {
    if (step === 1) {
      stopTracks(microphoneStream);
      setMicrophoneStream(null);
    }
    if (step === 2) {
      stopTracks(cameraStream);
      setCameraStream(null);
    }
    setError('');
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  };

  const enterFullscreen = async () => {
    setError('');
    if (!document.documentElement.requestFullscreen) {
      setError('Fullscreen is not supported in this browser. You can still continue.');
      return;
    }
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } catch {
      setError('Fullscreen could not be enabled. You can try again or continue without it.');
    }
  };

  const startInterview = () => {
    stopTracks(microphoneStream);
    stopTracks(cameraStream);
    navigate(`/interview/${type}`, { state: { onboardingComplete: true } });
  };

  return (
    <div className="page-container interview-onboarding-page" style={{ maxWidth: 760, margin: '48px auto', padding: '0 20px' }}>
      <h2>Before your {type} interview</h2>
      <p>Step {step + 1} of {STEPS.length}: {STEPS[step]}</p>
      <div className="onboarding-progress" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((title, index) => (
          <span key={title} className={index <= step ? 'onboarding-step-active' : ''} />
        ))}
      </div>

      {step === 0 && (
        <section className="onboarding-panel">
          <h3>Consent and interview rules</h3>
          <p>
            During the interview, the app detects and records tab switches, window focus loss,
            and fullscreen exits. These signals do not prevent leaving the page or guarantee
            that other resources are not being used.
          </p>
          <p>Microphone and camera checks are optional. No camera video is uploaded or stored.</p>
          <label className="consent-option">
            <input type="checkbox" checked={rulesAccepted} onChange={(e) => setRulesAccepted(e.target.checked)} />
            I understand the interview rules and integrity-event logging.
          </label>
          <label className="consent-option">
            <input type="checkbox" checked={microphoneConsent} onChange={(e) => setMicrophoneConsent(e.target.checked)} />
            I consent to a microphone level check in the next step.
          </label>
          <label className="consent-option">
            <input type="checkbox" checked={cameraConsent} onChange={(e) => setCameraConsent(e.target.checked)} />
            I optionally consent to a local camera and lighting check.
          </label>
          <button type="button" onClick={continueToNextStep} disabled={!rulesAccepted}>
            Continue
          </button>
        </section>
      )}

      {step === 1 && (
        <section className="onboarding-panel">
          <h3>Microphone check</h3>
          {microphoneConsent ? (
            <>
              <p>Microphone access starts only when you press the button below.</p>
              <button type="button" onClick={runMicrophoneCheck} disabled={checkingDevice || Boolean(microphoneStream)}>
                {checkingDevice ? 'Requesting permission...' : microphoneStream ? 'Microphone connected' : 'Enable microphone and test'}
              </button>
              {microphoneStream && (
                <div className="microphone-meter" role="meter" aria-label="Microphone input level" aria-valuenow={microphoneLevel} aria-valuemin="0" aria-valuemax="100">
                  <span style={{ width: `${microphoneLevel}%` }} />
                </div>
              )}
              <button type="button" className="secondary-button" onClick={continueToNextStep}>
                Continue without microphone
              </button>
            </>
          ) : (
            <>
              <p>You did not opt in to a microphone check. Voice answers can still request browser permission later when you choose them.</p>
              <button type="button" onClick={continueToNextStep}>Skip microphone check</button>
            </>
          )}
        </section>
      )}

      {step === 2 && (
        <section className="onboarding-panel">
          <h3>Optional camera and lighting check</h3>
          {cameraConsent ? (
            <>
              <p>The preview and brightness estimate stay in this browser. Video is not uploaded or stored.</p>
              <button type="button" onClick={runCameraCheck} disabled={checkingDevice || Boolean(cameraStream)}>
                {checkingDevice ? 'Requesting permission...' : cameraStream ? 'Camera connected' : 'Start optional camera check'}
              </button>
              {cameraStream && (
                <div className="camera-check">
                  <video ref={videoRef} autoPlay muted playsInline aria-label="Local camera preview" />
                  <p>
                    Lighting estimate: {brightness == null ? 'checking...' : brightness < 70 ? 'low' : brightness < 150 ? 'moderate' : 'good'}
                  </p>
                </div>
              )}
              <button type="button" className="secondary-button" onClick={continueToNextStep}>
                Skip camera and continue
              </button>
            </>
          ) : (
            <>
              <p>Camera use is optional and was not selected.</p>
              <button type="button" onClick={continueToNextStep}>Continue without camera</button>
            </>
          )}
        </section>
      )}

      {step === 3 && (
        <section className="onboarding-panel">
          <h3>Fullscreen and start</h3>
          <p>Fullscreen exits are recorded as integrity events. The interview time limit is shown after it starts.</p>
          <button type="button" onClick={enterFullscreen} disabled={isFullscreen}>
            {isFullscreen ? 'Fullscreen enabled' : 'Enter fullscreen'}
          </button>
          <button type="button" onClick={startInterview}>Start interview</button>
        </section>
      )}

      {error && <p role="alert" style={{ color: 'crimson' }}>{error}</p>}
      {step > 0 && (
        <button type="button" className="secondary-button" onClick={() => {
          if (step === 1) {
            stopTracks(microphoneStream);
            setMicrophoneStream(null);
          }
          if (step === 2) {
            stopTracks(cameraStream);
            setCameraStream(null);
          }
          setError('');
          setStep((current) => current - 1);
        }}>
          Back
        </button>
      )}
    </div>
  );
}

export default InterviewOnboarding;
