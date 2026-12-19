export function createBrowserVoiceProvider() {
  const browserAvailable = typeof window !== 'undefined';
  const synthesis = browserAvailable ? window.speechSynthesis : null;
  const Recognition = browserAvailable
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

  return {
    synthesisSupported: Boolean(
      synthesis && typeof window.SpeechSynthesisUtterance === 'function',
    ),
    recognitionSupported: Boolean(Recognition),
    getVoices() {
      return synthesis?.getVoices() || [];
    },
    speak({ text, voice, onStart, onEnd, onError }) {
      if (!synthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
        throw new Error('Speech playback is not supported in this browser.');
      }

      const utterance = new window.SpeechSynthesisUtterance(text);
      if (voice) utterance.voice = voice;
      utterance.onstart = onStart;
      utterance.onend = onEnd;
      utterance.onerror = onError;
      synthesis.speak(utterance);
    },
    cancelSpeech() {
      synthesis?.cancel();
    },
    createRecognition() {
      if (!Recognition) return null;
      return new Recognition();
    },
  };
}
