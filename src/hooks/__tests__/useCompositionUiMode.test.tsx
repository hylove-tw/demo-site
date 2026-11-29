import { act, renderHook } from '@testing-library/react';
import { COMPOSITION_UI_MODE_STORAGE_KEY, useCompositionUiMode } from '../useCompositionUiMode';

describe('useCompositionUiMode', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to simple and switches/persists advanced mode', () => {
    const { result } = renderHook(() => useCompositionUiMode());
    expect(result.current[0]).toBe('simple');
    act(() => result.current[1]('advanced'));
    expect(result.current[0]).toBe('advanced');
    expect(localStorage.getItem(COMPOSITION_UI_MODE_STORAGE_KEY)).toBe('advanced');
  });

  it('uses simple for an invalid stored value', () => {
    localStorage.setItem(COMPOSITION_UI_MODE_STORAGE_KEY, 'weird');
    const { result } = renderHook(() => useCompositionUiMode());
    expect(result.current[0]).toBe('simple');
  });
});
