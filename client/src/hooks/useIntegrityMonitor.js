import { useEffect, useRef, useState } from 'react';
import api from '../api/axios';

export function useIntegrityMonitor(interviewId, enabled) {
  const [violationCount, setViolationCount] = useState(0);
  const [lastWarning, setLastWarning] = useState('');
  const [monitorError, setMonitorError] = useState('');
  const [terminated, setTerminated] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  const reportedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !interviewId || terminated) return;
    reportedRef.current = Boolean(document.fullscreenElement);
    let lastFocusLossAt = 0;
    let lastFullscreenExitAt = 0;

    const reportViolation = async (type) => {
      const now = Date.now();
      if (type === 'tab_switch' || type === 'window_blur') {
        if (now - lastFocusLossAt < 1200) return;
        lastFocusLossAt = now;
      } else {
        if (now - lastFullscreenExitAt < 1200) return;
        lastFullscreenExitAt = now;
      }

      try {
        const res = await api.post(`/interview/${interviewId}/violation`, { type });
        setViolationCount(res.data.violationCount);
        setLastWarning(res.data.warning);
        setTerminated(Boolean(res.data.terminated));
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

    const handleWindowBlur = () => reportViolation('window_blur');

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
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [interviewId, enabled, terminated]);

  return { violationCount, lastWarning, monitorError, isFullscreen, terminated };
}