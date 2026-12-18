import type { ClipMeta } from '../../../../shared/types';

type ClipTableProps = {
  clips: ClipMeta[];
  disabled: boolean;
  ordered?: boolean;
  onRemove: (path: string) => void;
  onMove?: (index: number, offset: -1 | 1) => void;
};

export const ClipTable = ({ clips, disabled, ordered, onRemove, onMove }: ClipTableProps) => {
  if (!clips.length) {
    return <p className="rounded-md border border-dashed bg-background px-4 py-6 text-sm text-muted">No media added.</p>;
  }

  return (
    <ol className="divide-y rounded-md border">
      {clips.map((clip, index) => (
        <li key={clip.path} className="flex items-center gap-2 px-3 py-2 sm:gap-3">
          {ordered && <span className="w-5 shrink-0 text-center text-xs tabular-nums text-muted">{index + 1}</span>}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={clip.path}>{clip.name}</p>
            <p className={`truncate text-xs ${clip.error ? 'text-rose-700' : 'text-muted'}`} title={clip.error ?? undefined}>
              {clip.error || [clip.durationLabel, clip.hasVideo ? clip.resolution : 'Audio', clip.hasVideo ? clip.videoCodec : clip.audioCodec, clip.sizeLabel].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            {ordered && (
              <>
                <button className="icon-button" type="button" disabled={disabled || index === 0} onClick={() => onMove?.(index, -1)} aria-label={`Move ${clip.name} up`} title="Move up">↑</button>
                <button className="icon-button" type="button" disabled={disabled || index === clips.length - 1} onClick={() => onMove?.(index, 1)} aria-label={`Move ${clip.name} down`} title="Move down">↓</button>
              </>
            )}
            <button className="icon-button" type="button" disabled={disabled} onClick={() => onRemove(clip.path)} aria-label={`Remove ${clip.name}`} title="Remove clip">×</button>
          </div>
        </li>
      ))}
    </ol>
  );
};
