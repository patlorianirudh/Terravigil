import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { api } from '../services/api';
import type { SafePathRequest, SafePathResult } from '../domain/types';

/** Debounce before an automatic recompute so a burst of new detections costs one solve. */
const AUTO_RECOMPUTE_DEBOUNCE_MS = 1500;

export function useSafePath() {
  const calculateMutation = useMutation({
    mutationFn: (req: SafePathRequest) => api.calculateSafePath(req),
  });

  // Keep the latest request so an automatic recompute can replay it without the
  // caller re-supplying the endpoints on every detection change.
  const lastRequest = useRef<SafePathRequest | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const calculateSafePath = useCallback(
    async (req: SafePathRequest): Promise<SafePathResult> => {
      lastRequest.current = req;
      return calculateMutation.mutateAsync(req);
    },
    [calculateMutation],
  );

  /**
   * Re-run the last request after a short debounce. Used when new detections
   * arrive so the drawn route reflects the current evidence without the
   * operator pressing Compute route again. A no-op until a route was requested.
   */
  const scheduleRecompute = useCallback(() => {
    if (lastRequest.current === null) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      const request = lastRequest.current;
      if (request === null) return;
      // A failed automatic pass must not surface as an operator error; the
      // previous route stays on the map and the manual button remains available.
      calculateMutation.mutate(request);
    }, AUTO_RECOMPUTE_DEBOUNCE_MS);
  }, [calculateMutation]);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const reset = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    lastRequest.current = null;
    calculateMutation.reset();
  }, [calculateMutation]);

  return {
    calculateSafePath,
    scheduleRecompute,
    isCalculating: calculateMutation.isPending,
    result: calculateMutation.data,
    error: calculateMutation.error,
    reset,
  };
}
