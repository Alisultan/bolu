'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type Feedback = {
  type: 'success' | 'error';
  message: string;
  visible: boolean;
} | null;

export function FeedbackMessage({ feedback }: { feedback: Feedback }) {
  if (!feedback) return null;

  const styles =
    feedback.type === 'success'
      ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
      : 'bg-red-50 text-red-700 ring-red-200';

  return (
    <p
      role="status"
      className={`rounded-2xl px-4 py-3 text-sm font-medium ring-1 ring-inset transition-all duration-300 ease-out ${
        feedback.visible
          ? 'translate-y-0 opacity-100'
          : '-translate-y-1 opacity-0'
      } ${styles}`}
    >
      {feedback.message}
    </p>
  );
}

export function useFeedback(duration = 2500) {
  const [feedback, setFeedback] = useState<Feedback>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const removeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (removeTimeoutRef.current) {
      clearTimeout(removeTimeoutRef.current);
      removeTimeoutRef.current = null;
    }
  }, []);

  const clearFeedback = useCallback(() => {
    clearTimers();

    setFeedback(null);
  }, [clearTimers]);

  const showFeedback = useCallback((type: 'success' | 'error', message: string) => {
    clearTimers();

    setFeedback({ type, message, visible: false });
    requestAnimationFrame(() => {
      setFeedback({ type, message, visible: true });
    });
    timeoutRef.current = setTimeout(() => {
      setFeedback((currentFeedback) =>
        currentFeedback
          ? { ...currentFeedback, visible: false }
          : currentFeedback
      );
      timeoutRef.current = null;
      removeTimeoutRef.current = setTimeout(() => {
        setFeedback(null);
        removeTimeoutRef.current = null;
      }, 300);
    }, duration);
  }, [clearTimers, duration]);

  useEffect(
    () => () => {
      clearTimers();
    },
    [clearTimers]
  );

  const showError = useCallback(
    (message: string) => showFeedback('error', message),
    [showFeedback]
  );
  const showSuccess = useCallback(
    (message: string) => showFeedback('success', message),
    [showFeedback]
  );

  return useMemo(
    () => ({
      feedback,
      clearFeedback,
      showError,
      showSuccess,
    }),
    [clearFeedback, feedback, showError, showSuccess]
  );
}
