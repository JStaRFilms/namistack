import { useState } from 'react';
import type { CommandPreview } from '../../../../shared/types';

type CommandPanelProps = {
  preview: CommandPreview;
  busy: boolean;
  ready: boolean;
  running: boolean;
  label: string;
  showCopy: boolean;
  onRun: () => void;
  onCancel: () => void;
};

export const CommandPanel = ({ preview, busy, ready, running, label, showCopy, onRun, onCancel }: CommandPanelProps) => {
  const [feedback, setFeedback] = useState<{ command: string; text: string }>();

  const copy = async () => {
    try {
      await window.ffmpegUI.copyCommand(preview.display);
      setFeedback({ command: preview.display, text: 'Copied' });
    } catch {
      setFeedback({ command: preview.display, text: 'Could not copy' });
    }
  };

  return (
    <section className="panel space-y-3">
      {preview.outputPaths.length === 1 && (
        <p className="break-all text-xs text-muted" title={preview.outputPaths[0]}>{preview.outputPaths[0]}</p>
      )}
      {preview.outputPaths.length > 1 && (
        <p className="text-sm text-muted">{preview.outputPaths.length} separate output files</p>
      )}
      {preview.warnings.length > 0 && (
        <ul className="space-y-1 text-sm text-muted" aria-live="polite">
          {preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="button button-primary" type="button" disabled={busy || !ready || !preview.steps.length || running} onClick={onRun}>
          {running ? 'Running…' : label}
        </button>
        {running && <button className="button" type="button" onClick={onCancel}>Cancel</button>}
        {showCopy && (
          <button className="button" type="button" disabled={busy || !preview.steps.length} onClick={copy}>
            {feedback?.command === preview.display ? feedback.text : 'Copy command'}
          </button>
        )}
      </div>
    </section>
  );
};
