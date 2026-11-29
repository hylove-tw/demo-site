import React from 'react';
import { CompositionUiMode } from '../hooks/useCompositionUiMode';

interface Props {
  mode: CompositionUiMode;
  onChange: (mode: CompositionUiMode) => void;
}

const CompositionUiModeToggle: React.FC<Props> = ({ mode, onChange }) => (
  <div role="group" aria-label="參數顯示模式" data-testid="ui-mode-toggle" className="join">
    <button type="button" className={`btn btn-sm join-item ${mode === 'simple' ? 'btn-active' : ''}`} aria-pressed={mode === 'simple'} onClick={() => onChange('simple')}>預設模式</button>
    <button type="button" className={`btn btn-sm join-item ${mode === 'advanced' ? 'btn-active' : ''}`} aria-pressed={mode === 'advanced'} onClick={() => onChange('advanced')}>進階模式</button>
  </div>
);

export default CompositionUiModeToggle;
