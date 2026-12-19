import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBrowserVoiceProvider } from '../services/voice/browserVoiceProvider';

export function useSpeechSynthesis() {
  const provider = useMemo(() => createBrowserVoiceProvider(), []);
  const [voices, setVoices] = useState([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState('');
  const voicesRef = useRef([]);
  const supported = provider.synthesisSupported;

  useEffect(() => {
    voicesRef.current = voices;
  }, [voices]);

  useEffect(() => {
    if (!supported) return undefined;

    const synthesis = window.speechSynthesis;
    const updateVoices = () => setVoices(provider.getVoices());
    updateVoices();
    synthesis.addEventListener?.('voiceschanged', updateVoices);

    return () => synthesis.removeEventListener?.('voiceschanged', updateVoices);
  }, [provider, supported]);

  useEffect(() => () => provider.cancelSpeech(), [provider]);

  const cancel = useCallback(() => {
    provider.cancelSpeech();
    setIsSpeaking(false);
  }, [provider]);

  const speak = useCallback((text, voiceURI) => {
    if (!supported || !text) return;

    provider.cancelSpeech();
    setError('');
    setIsSpeaking(false);
    const voice = voicesRef.current.find((item) => item.voiceURI === voiceURI);

    try {
      provider.speak({
        text,
        voice,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: (event) => {
          setIsSpeaking(false);
          if (event.error !== 'canceled' && event.error !== 'interrupted') {
            setError('The interviewer voice could not be played.');
          }
        },
      });
    } catch (err) {
      setIsSpeaking(false);
      setError(err.message || 'The interviewer voice could not be played.');
    }
  }, [provider, supported]);

  return { supported, voices, isSpeaking, error, speak, cancel };
}
