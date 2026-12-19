import { useEffect, useRef, useState } from 'react';
import api from '../api/axios';

export function useIntegrityMonitor(interviewId, enabled) {
  const [violationCount, setViolationCount] = useState(0);
  const [lastWarning, setLastWarning] = useState('');
  const [monitorError, setMonitorError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  const reportedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !interviewId) return;
    reportedRef.current = Boolean(document.fullscreenElement);

    const reportViolation = async (type) => {
      try {
        const res = await api.post(`/interview/${interviewId}/violation`, { type });
        setViolationCount(res.data.violationCount);
        setLastWarning(res.data.warning);
        setMonitorError('');
      } catch (err) {
        console.error('Failed to report violation', err);
        setMonitorError('Could not save an integrity event. Check your connection.');
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        reportViolation('tab_switch');
      }
    };

    const handleFullscreenChange = () => {
      const fullscreen = Boolean(document.fullscreenElement);
      setIsFullscreen(fullscreen);
      if (!document.fullscreenElement && reportedRef.current) {
        reportViolation('fullscreen_exit');
      }
      reportedRef.current = fullscreen;
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [interviewId, enabled]);

  return { violationCount, lastWarning, monitorError, isFullscreen };
}