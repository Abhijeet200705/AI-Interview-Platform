import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBrowserVoiceProvider } from '../services/voice/browserVoiceProvider';

export function useSpeechRecognition() {
  const provider = useMemo(() => createBrowserVoiceProvider(), []);
  const recognitionRef = useRef(null);
  const baseTranscriptRef = useRef('');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState('');
  const supported = provider.recognitionSupported;

  useEffect(() => () => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    recognition.onresult = null;
    recognition.onstart = null;
    recognition.onerror = null;
    recognition.onend = null;
    recognition.abort();
  }, []);

  const start = useCallback(() => {
    if (!supported || listening) return;

    const recognition = provider.createRecognition();
    if (!recognition) return;

    baseTranscriptRef.current = transcript.trim();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = navigator.language || 'en-US';
    recognition.onstart = () => {
      setListening(true);
      setError('');
    };
    recognition.onresult = (event) => {
      let finalText = '';
      let interimText = '';
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      const base = baseTranscriptRef.current;
      setTranscript([base, finalText.trim()].filter(Boolean).join(' '));
      setInterimTranscript(interimText.trim());
    };
    recognition.onerror = (event) => {
      setListening(false);
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setError('Voice input failed. Check microphone permission or type your answer instead.');
      }
    };
    recognition.onend = () => {
      setListening(false);
      setInterimTranscript('');
    };
    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      setListening(false);
      setError('Voice input could not start. Try again or type your answer.');
    }
  }, [listening, provider, supported, transcript]);

  const stop = useCallback(() => {
    if (!listening) return;
    try {
      recognitionRef.current?.stop();
    } catch {
      setListening(false);
    }
  }, [listening]);

  const reset = useCallback(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    baseTranscriptRef.current = '';
    setListening(false);
    setTranscript('');
    setInterimTranscript('');
    setError('');
  }, []);

  return { supported, listening, transcript, interimTranscript, error, start, stop, reset };
}
