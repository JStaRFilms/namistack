import { audioFormats, isAudioFormat, type WorkflowState } from '../../../../shared/types';

type ActionEditorProps = {
  workflow: WorkflowState;
  quick: boolean;
  onOutputChange: (patch: Partial<Pick<WorkflowState, 'outputDirectory' | 'outputName'>>) => void;
  onSelectOutputDirectory: () => void;
  onShrinkChange: (patch: Partial<WorkflowState['shrink']>) => void;
  onConvertChange: (patch: Partial<WorkflowState['convert']>) => void;
  onMergeChange: (patch: Partial<WorkflowState['merge']>) => void;
  onSplitChange: (patch: Partial<WorkflowState['split']>) => void;
};

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="grid min-w-0 gap-1.5 text-sm font-medium">
    <span>{label}</span>
    {children}
  </label>
);

const videoFormats = ['mp4', 'mkv', 'mov', 'webm'];
const videoCodecs = { libx264: 'H.264', libx265: 'H.265', 'libvpx-vp9': 'VP9' };

export const ActionEditor = ({
  workflow, quick, onOutputChange, onSelectOutputDirectory, onShrinkChange, onConvertChange, onMergeChange, onSplitChange
}: ActionEditorProps) => {
  const { action, clips, convert, shrink, merge, split } = workflow;
  const batch = action !== 'merge' && clips.length > 1;
  const audioFormat = isAudioFormat(convert.container) ? audioFormats[convert.container] : null;
  const audioMerge = clips.some((clip) => !clip.error && !clip.hasVideo);
  const splitMinutes = Math.floor(split.durationSeconds / 60);
  const splitSeconds = split.durationSeconds % 60;

  return (
    <section className="panel space-y-4">
      <h2 className="text-base font-semibold">{quick ? 'Compression settings' : 'Output settings'}</h2>
      {action === 'shrink' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={batch ? 'Target size per video (MB)' : 'Target size (MB)'}>
            <input className="field" type="number" min={1} value={shrink.targetSizeMb}
              onChange={(event) => onShrinkChange({ targetSizeMb: Number(event.target.value) })} />
          </Field>
          {!quick && (
            <>
              <Field label="Container">
                <select className="field" value={shrink.container} onChange={(event) => {
                  const container = event.target.value;
                  onShrinkChange({
                    container,
                    videoCodec: container === 'webm' ? 'libvpx-vp9' : shrink.videoCodec === 'libvpx-vp9' && container === 'mp4' ? 'libx264' : shrink.videoCodec
                  });
                }}>
                  {['mp4', 'mkv', 'webm'].map((format) => <option key={format} value={format}>{format.toUpperCase()}</option>)}
                </select>
              </Field>
              <Field label="Video codec">
                <select className="field" value={shrink.videoCodec} onChange={(event) => onShrinkChange({ videoCodec: event.target.value })}>
                  {Object.entries(videoCodecs).map(([key, name]) => (
                    <option key={key} value={key} disabled={shrink.container === 'webm' ? key !== 'libvpx-vp9' : shrink.container === 'mp4' && key === 'libvpx-vp9'}>{name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Audio bitrate (kbps)">
                <input className="field" type="number" min={32} value={shrink.audioBitrateKbps}
                  onChange={(event) => onShrinkChange({ audioBitrateKbps: Number(event.target.value) })} />
              </Field>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" checked={shrink.twoPass} onChange={(event) => onShrinkChange({ twoPass: event.target.checked })} />
                Use two passes for a closer size match
              </label>
            </>
          )}
        </div>
      )}

      {action === 'convert' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Format">
            <select className="field" value={convert.container} onChange={(event) => {
              const container = event.target.value;
              if (container === 'webm') onConvertChange({ container, videoCodec: 'libvpx-vp9', audioCodec: 'libopus' });
              else if (convert.container === 'webm' && !isAudioFormat(container)) {
                onConvertChange({ container, videoCodec: 'libx264', audioCodec: 'aac' });
              } else onConvertChange({ container });
            }}>
              <optgroup label="Video">
                {videoFormats.map((format) => <option key={format} value={format}>{format.toUpperCase()}</option>)}
              </optgroup>
              <optgroup label="Audio">
                {Object.keys(audioFormats).map((format) => <option key={format} value={format}>{format.toUpperCase()}</option>)}
              </optgroup>
            </select>
          </Field>
          {audioFormat ? (
            audioFormat.bitrate && <Field label="Audio bitrate (kbps)">
              <input className="field" type="number" min={32} value={convert.audioBitrateKbps}
                onChange={(event) => onConvertChange({ audioBitrateKbps: Number(event.target.value) })} />
            </Field>
          ) : (
            <>
              <Field label="Quality mode">
                <select className="field" value={convert.qualityMode} onChange={(event) => {
                  const qualityMode = event.target.value;
                  if (qualityMode === 'crf' || qualityMode === 'bitrate' || qualityMode === 'copy') onConvertChange({ qualityMode });
                }}>
                  <option value="crf">Constant quality (CRF)</option>
                  <option value="bitrate">Bitrate</option>
                  <option value="copy">Copy streams</option>
                </select>
              </Field>
              {convert.qualityMode !== 'copy' && (
                <>
                  <Field label="Video codec">
                    <select className="field" value={convert.videoCodec} onChange={(event) => onConvertChange({ videoCodec: event.target.value })}>
                      {Object.entries(videoCodecs).map(([key, name]) => (
                        <option key={key} value={key} disabled={convert.container === 'webm' && key !== 'libvpx-vp9'}>{name}</option>
                      ))}
                      <option value="copy">Copy</option>
                    </select>
                  </Field>
                  <Field label="Audio codec">
                    <select className="field" value={convert.audioCodec} onChange={(event) => onConvertChange({ audioCodec: event.target.value })}>
                      <option value="aac" disabled={convert.container === 'webm'}>AAC</option><option value="libopus">Opus</option><option value="copy">Copy</option>
                    </select>
                  </Field>
                  {convert.qualityMode === 'crf' ? (
                    <>
                      <Field label="CRF">
                        <input className="field" type="number" min={0} max={51} value={convert.crf}
                          onChange={(event) => onConvertChange({ crf: Number(event.target.value) })} />
                      </Field>
                      {convert.videoCodec !== 'libvpx-vp9' && convert.videoCodec !== 'copy' && (
                        <Field label="Encoder preset">
                          <select className="field" value={convert.preset} onChange={(event) => onConvertChange({ preset: event.target.value })}>
                            {['veryfast', 'fast', 'medium', 'slow'].map((preset) => <option key={preset}>{preset}</option>)}
                          </select>
                        </Field>
                      )}
                    </>
                  ) : (
                    <>
                      <Field label="Video bitrate (kbps)">
                        <input className="field" type="number" min={128} value={convert.videoBitrateKbps}
                          onChange={(event) => onConvertChange({ videoBitrateKbps: Number(event.target.value) })} />
                      </Field>
                      <Field label="Audio bitrate (kbps)">
                        <input className="field" type="number" min={32} value={convert.audioBitrateKbps}
                          onChange={(event) => onConvertChange({ audioBitrateKbps: Number(event.target.value) })} />
                      </Field>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {action === 'merge' && (
        <>
          <Field label="Container">
            <select className="field" value={merge.container} onChange={(event) => onMergeChange({ container: event.target.value })}>
              {(audioMerge ? ['mka', 'm4a', 'mp3', 'wav', 'flac', 'opus', 'mp4', 'mkv', 'mov'] : ['mp4', 'mkv', 'mov']).map((format) => (
                <option key={format} value={format}>{format.toUpperCase()}</option>
              ))}
            </select>
          </Field>
          <p className="text-sm text-muted">Use clips with matching codecs and stream settings for a lossless join.</p>
        </>
      )}

      {(action === 'shrink' && shrink.videoCodec === 'libvpx-vp9' ||
        action === 'convert' && !audioFormat && convert.videoCodec === 'libvpx-vp9' && convert.qualityMode !== 'copy') && (
        <p className="text-sm text-muted">VP9 encoding can take longer than H.264.</p>
      )}

      {action === 'split' && (
        <div className="grid gap-4">
          <Field label="Split mode">
            <select className="field" value={split.mode} onChange={(event) => {
              onSplitChange(event.target.value === 'lossless' ? { mode: 'lossless', maxSizeMb: null } : { mode: 'exact' });
            }}>
              <option value="exact">Exact duration · MP4</option>
              <option value="lossless">Lossless · MKV</option>
            </select>
          </Field>
          <p className="text-sm text-muted">
            {split.mode === 'exact'
              ? 'Cuts at the closest frame and re-encodes each part. The final part can be shorter.'
              : 'Keeps the original quality and cuts at existing keyframes. Use Exact duration to set a size limit.'}
          </p>
          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-2 text-sm font-medium">Length of each part</legend>
            <Field label="Minutes">
              <input className="field" type="number" min={0} step={1} value={splitMinutes}
                onChange={(event) => onSplitChange({ durationSeconds: Math.max(0, Math.trunc(Number(event.target.value))) * 60 + splitSeconds })} />
            </Field>
            <Field label="Seconds">
              <input className="field" type="number" min={0} max={59} step={1} value={splitSeconds}
                onChange={(event) => onSplitChange({ durationSeconds: splitMinutes * 60 + Math.max(0, Math.min(59, Math.trunc(Number(event.target.value)))) })} />
            </Field>
          </fieldset>
          {split.mode === 'exact' && (
            <Field label="Maximum size per part (MB)">
              <input className="field" type="number" min={0.01} step="any" value={split.maxSizeMb ?? ''}
                placeholder="No size limit"
                onChange={(event) => onSplitChange({ maxSizeMb: event.target.value === '' ? null : Number(event.target.value) })} />
            </Field>
          )}
        </div>
      )}

      <div className="grid gap-3 border-t pt-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <Field label="Output folder">
            <input className="field" value={workflow.outputDirectory}
              placeholder={action === 'merge' ? 'First clip’s folder' : 'Same folder as each input'}
              onChange={(event) => onOutputChange({ outputDirectory: event.target.value })} />
          </Field>
          <button className="button" type="button" onClick={onSelectOutputDirectory}>Browse</button>
        </div>
        {!quick && !batch && (
          <Field label={action === 'split' ? 'Output name prefix' : 'Output name'}>
            <input className="field" value={workflow.outputName} placeholder="Name automatically"
              onChange={(event) => onOutputChange({ outputName: event.target.value })} />
          </Field>
        )}
      </div>
    </section>
  );
};
