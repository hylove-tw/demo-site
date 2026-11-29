import { useCallback, useState } from 'react';

export type CompositionUiMode = 'simple' | 'advanced';
export const COMPOSITION_UI_MODE_STORAGE_KEY = 'hylove:composition-ui-mode';

function readMode(): CompositionUiMode {
  if (typeof window === 'undefined') return 'simple';
  try {
    return window.localStorage.getItem(COMPOSITION_UI_MODE_STORAGE_KEY) === 'advanced' ? 'advanced' : 'simple';
  } catch {
    return 'simple';
  }
}

export function useCompositionUiMode(): [CompositionUiMode, (mode: CompositionUiMode) => void] {
  const [mode, setModeState] = useState<CompositionUiMode>(readMode);
  const setMode = useCallback((next: CompositionUiMode) => {
    setModeState(next);
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(COMPOSITION_UI_MODE_STORAGE_KEY, next);
    } catch {
      // Storage may be unavailable in private or server-rendered contexts.
    }
  }, []);
  return [mode, setMode];
}
