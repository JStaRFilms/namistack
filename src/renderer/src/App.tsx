import mark from '../../../assets/brand/namistack-mark.svg';
import { ClipTable } from './features/clips/ClipTable';
import { ActionEditor } from './features/workflow/ActionEditor';
import { ActionRail } from './features/workflow/ActionRail';
import { CommandPanel } from './features/workflow/CommandPanel';
import { FlagsPanel } from './features/workflow/FlagsPanel';
import { JobPanel } from './features/workflow/JobPanel';
import { SettingsPanel } from './features/workflow/SettingsPanel';
import { useWorkflow } from './features/workflow/useWorkflow';

const quick = new URLSearchParams(window.location.search).has('compress');
const runLabel = { shrink: 'Compress', convert: 'Convert', merge: 'Merge clips', split: 'Split video' };
const workbenchPane = 'lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:[scrollbar-gutter:stable]';

export default function App() {
  const model = useWorkflow(quick);
  const { workflow, capabilities, preview, job, busy, error } = model;
  const locked = busy.fileDialog || busy.run;
  const ready = capabilities?.status === 'ready';
  const count = workflow.clips.length;

  return (
    <div className={`mx-auto grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden px-4 sm:px-6 ${quick ? 'max-w-lg' : 'max-w-6xl'}`}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b py-4 sm:py-5">
        <div className="flex items-center gap-3">
          <img src={mark} alt="" className="h-9 w-9" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{quick ? 'Compress videos' : 'NamiStack'}</h1>
            <p className="text-xs text-muted">
              {busy.capabilities ? 'Checking FFmpeg…' : ready ? 'FFmpeg ready' : 'FFmpeg setup needed'}
            </p>
          </div>
        </div>
        {quick ? (
          <button className="button" type="button" disabled={busy.fileDialog} onClick={model.openWorkbench}>Open NamiStack</button>
        ) : (
          <button className="button button-primary" type="button" disabled={locked} onClick={model.openFiles}>Add media</button>
        )}
      </header>

      <main className={`flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain py-4 sm:py-5 ${quick ? '' : 'lg:overflow-hidden'}`}>
        {!quick && <ActionRail value={workflow.action} onChange={model.setAction} />}
        {error && <p role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <div className={`grid items-start gap-4 ${quick ? '' : 'lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:items-stretch'}`}>
          <section aria-label="Media and output settings" className={`min-w-0 space-y-4 ${quick ? '' : workbenchPane}`}>
            <section className="panel space-y-3" aria-busy={busy.fileDialog}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">{quick ? 'Selected videos' : 'Media'} <span className="text-sm font-normal text-muted">({count})</span></h2>
                <button className="button" type="button" disabled={locked || !count} onClick={model.clearClips}>Clear list</button>
              </div>
              {busy.fileDialog && <p role="status" className="text-sm text-muted">Reading media…</p>}
              {workflow.action === 'merge' && count > 0 && <p className="text-sm text-muted">Clips merge from top to bottom.</p>}
              <ClipTable clips={workflow.clips} disabled={locked} ordered={workflow.action === 'merge'} onRemove={model.removeClip} onMove={model.moveClip} />
            </section>
            <ActionEditor
              workflow={workflow}
              quick={quick}
              onOutputChange={model.updateOutput}
              onSelectOutputDirectory={model.selectOutputDirectory}
              onShrinkChange={model.updateShrink}
              onConvertChange={model.updateConvert}
              onMergeChange={model.updateMerge}
              onSplitChange={model.updateSplit}
            />
          </section>

          <section aria-label="Job and advanced settings" className={`min-w-0 space-y-4 ${quick ? '' : workbenchPane}`}>
            <CommandPanel
              preview={preview}
              busy={busy.preview || busy.capabilities || busy.fileDialog}
              ready={ready}
              running={busy.run}
              label={runLabel[workflow.action]}
              showCopy={!quick && workflow.action !== 'split'}
              onRun={model.runWorkflow}
              onCancel={model.cancelWorkflow}
            />
            <JobPanel job={job} />
            {!quick && (
              <>
                {workflow.action !== 'split' && <details className="panel">
                  <summary className="cursor-pointer text-sm font-semibold">Advanced flags</summary>
                  <FlagsPanel definitions={capabilities?.flags ?? []} selectedFlags={workflow.flags} onToggle={model.setFlagEnabled} onValueChange={model.setFlagValue} />
                </details>}
                <details className="panel" open={!ready && !busy.capabilities ? true : undefined}>
                  <summary className="cursor-pointer text-sm font-semibold">FFmpeg settings</summary>
                  <SettingsPanel capabilities={capabilities} settings={model.settings} saving={busy.capabilities}
                    onChange={model.updateSettings} onBrowse={model.browseBinary} onSave={model.saveAppSettings} />
                </details>
              </>
            )}
          </section>
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t py-3 text-xs text-muted">
        <span>© J Star Film Studios</span>
        {!quick && <button className="button" type="button" onClick={() => void window.ffmpegUI.checkForUpdates()}>Check for updates</button>}
      </footer>
    </div>
  );
}
