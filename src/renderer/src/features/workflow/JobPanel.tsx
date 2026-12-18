import type { JobSnapshot } from '../../../../shared/types';

const labels: Record<JobSnapshot['status'], string> = {
  idle: '',
  running: 'Processing',
  success: 'Complete',
  error: 'Failed',
  cancelled: 'Cancelled'
};

export const JobPanel = ({ job }: { job: JobSnapshot }) => {
  if (job.status === 'idle') return null;

  return (
    <section className="panel space-y-3">
      <div className="flex items-center justify-between text-sm" role="status">
        <h2 className="font-semibold">{labels[job.status]}</h2>
        <span className="tabular-nums text-muted">{Math.round(job.progress * 100)}%</span>
      </div>
      {job.status === 'running' && (
        <div className="flex justify-between gap-2 text-xs text-muted">
          <p className="min-w-0 truncate" title={job.currentStep}>{job.currentStep}</p>
          {Number.parseFloat(job.speed) > 0 && <span className="shrink-0 tabular-nums">{job.speed} speed</span>}
        </div>
      )}
      <progress className="block h-2 w-full overflow-hidden rounded-full accent-primary" max={1} value={job.progress} aria-label="Job progress" />
      {job.error && <p className="break-words text-sm text-rose-700">{job.error}</p>}
      {!!job.completedOutputs.length && (
        <ul className="max-h-44 space-y-2 overflow-y-auto">
          {job.completedOutputs.map((output) => (
            <li className="flex items-center gap-2 text-xs" key={output}>
              <span className="min-w-0 flex-1 truncate" title={output}>{output.split(/[\\/]/).at(-1)}</span>
              <button type="button" className="button" onClick={() => void window.ffmpegUI.revealOutput(output)}>Show in folder</button>
            </li>
          ))}
        </ul>
      )}
      {!!job.logs.length && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">FFmpeg log</summary>
          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-background p-3 text-[11px]">{job.logs.join('\n')}</pre>
        </details>
      )}
    </section>
  );
};
