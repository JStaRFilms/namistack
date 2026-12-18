import { startTransition, useEffect, useState } from 'react';
import {
  defaultSettings,
  defaultWorkflowState,
  emptyCommandPreview,
  emptyJobSnapshot
} from '../../../../shared/defaults';
import type {
  ActionKind,
  AppSettings,
  ClipMeta,
  CommandPreview,
  ConvertSettings,
  FfmpegCapabilities,
  JobSnapshot,
  MergeSettings,
  SelectedFlag,
  ShrinkSettings,
  WorkflowState
} from '../../../../shared/types';
import { isAudioFormat } from '../../../../shared/types';

const nextWorkflowAfterClips = (current: WorkflowState, clips: ClipMeta[]): WorkflowState => {
  if (clips.length === 0) return current;

  const mergedClips = [...current.clips];

  for (const clip of clips) {
    const existingIndex = mergedClips.findIndex((currentClip) => currentClip.path === clip.path);
    if (existingIndex >= 0) {
      mergedClips[existingIndex] = clip;
    } else {
      mergedClips.push(clip);
    }
  }

  const audioOnlyInput = mergedClips.some((clip) => !clip.hasVideo && !clip.error);
  return {
    ...current,
    clips: mergedClips,
    outputName: current.action !== 'merge' && mergedClips.length > 1 ? '' : current.outputName,
    convert: audioOnlyInput && !isAudioFormat(current.convert.container)
      ? { ...current.convert, container: 'mp3' }
      : current.convert,
    merge: audioOnlyInput && current.merge.container === 'mp4' ? { container: 'mka' } : current.merge
  };
};

export const useWorkflow = (quick: boolean) => {
  const [workflow, setWorkflow] = useState<WorkflowState>(defaultWorkflowState);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [capabilities, setCapabilities] = useState<FfmpegCapabilities | null>(null);
  const [preview, setPreview] = useState<CommandPreview>(emptyCommandPreview);
  const [job, setJob] = useState<JobSnapshot>(emptyJobSnapshot);
  const [busy, setBusy] = useState({
    capabilities: true,
    preview: false,
    fileDialog: false,
    run: false
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([window.ffmpegUI.loadSettings(), window.ffmpegUI.loadCapabilities()])
      .then(([loadedSettings, result]) => {
        if (!active) return;
        startTransition(() => {
          setSettings(loadedSettings);
          setCapabilities(result);
          setBusy((current) => ({ ...current, capabilities: false }));
        });
      })
      .catch((err) => {
        if (!active) return;
        setBusy((current) => ({ ...current, capabilities: false }));
        setError(err instanceof Error ? err.message : 'Failed to load FFmpeg capabilities.');
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let current = true;
    const applyJob = (snapshot: JobSnapshot) => {
      setJob(snapshot);
      setBusy((previous) => ({ ...previous, run: snapshot.status === 'running' }));
    };
    const unsubscribe = window.ffmpegUI.onJobUpdate(applyJob);
    void window.ffmpegUI.loadJob().then((snapshot) => {
      if (current) applyJob(snapshot);
    });
    return () => {
      current = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    let queue = Promise.resolve();
    const receive = () => {
      queue = queue.then(async () => {
        if (!active) return;
        setBusy((current) => ({ ...current, fileDialog: true }));
        try {
          if (!quick) {
            const imports = await window.ffmpegUI.takeWorkbenchImports();
            if (active && imports.length) setWorkflow((current) => imports.reduce((next, entry) => {
              const action = entry.action ?? next.action;
              return nextWorkflowAfterClips({ ...next, action }, entry.clips);
            }, current));
            return;
          }
          const clips = await window.ffmpegUI.takeExplorerFiles();
          if (active && clips.length) setWorkflow((current) => {
            const next = nextWorkflowAfterClips({ ...current, clips: [] }, clips);
            const inputSizes = clips.flatMap((clip) => clip.hasVideo && clip.sizeBytes ? [clip.sizeBytes] : []);
            if (inputSizes.length) {
              const targetSizeMb = Math.max(1, Math.floor(Math.min(...inputSizes) * 0.75 / 1024 ** 2));
              return { ...next, shrink: { ...next.shrink, targetSizeMb: Math.min(next.shrink.targetSizeMb, targetSizeMb) } };
            }
            return next;
          });
        } catch (err) {
          if (active) setError(err instanceof Error ? err.message : 'Failed to open the Explorer selection.');
        } finally {
          if (active) setBusy((current) => ({ ...current, fileDialog: false }));
        }
      });
    };
    const unsubscribe = quick
      ? window.ffmpegUI.onExplorerFiles(receive)
      : window.ffmpegUI.onWorkbenchImport(receive);
    receive();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [quick]);

  useEffect(() => {
    if (!capabilities) return;
    let active = true;
    setBusy((current) => ({ ...current, preview: true }));

    window.ffmpegUI
      .buildPreview(workflow)
      .then((nextPreview) => {
        if (!active) return;
        startTransition(() => {
          setPreview(nextPreview);
          setBusy((current) => ({ ...current, preview: false }));
        });
      })
      .catch((err) => {
        if (!active) return;
        setBusy((current) => ({ ...current, preview: false }));
        setError(err instanceof Error ? err.message : 'Failed to build the FFmpeg command.');
      });

    return () => {
      active = false;
    };
  }, [workflow, capabilities]);

  const openFiles = async () => {
    setBusy((current) => ({ ...current, fileDialog: true }));
    setError(null);
    try {
      const clips = await window.ffmpegUI.openFiles();
      setWorkflow((current) => nextWorkflowAfterClips(current, clips));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open files.');
    } finally {
      setBusy((current) => ({ ...current, fileDialog: false }));
    }
  };

  const openWorkbench = async () => {
    setError(null);
    try {
      await window.ffmpegUI.openWorkbench(workflow.clips);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open NamiStack.');
    }
  };

  const removeClip = (path: string) => {
    setWorkflow((current) => {
      const clips = current.clips.filter((clip) => clip.path !== path);
      const merge = clips.some((clip) => !clip.error && !clip.hasVideo) || ['mp4', 'mkv', 'mov'].includes(current.merge.container)
        ? current.merge : defaultWorkflowState.merge;
      return { ...current, clips, merge };
    });
  };

  const clearClips = () => {
    setWorkflow((current) => ({ ...current, clips: [], outputName: '', merge: defaultWorkflowState.merge }));
    setError(null);
  };

  const moveClip = (index: number, offset: -1 | 1) => {
    setWorkflow((current) => {
      const destination = index + offset;
      if (destination < 0 || destination >= current.clips.length) return current;
      const clips = [...current.clips];
      [clips[index], clips[destination]] = [clips[destination], clips[index]];
      return { ...current, clips };
    });
  };

  const selectOutputDirectory = async () => {
    const selected = await window.ffmpegUI.selectOutputDirectory();
    if (!selected) return;
    setWorkflow((current) => ({ ...current, outputDirectory: selected }));
  };

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((current) => ({
      ...current,
      ...patch
    }));
  };

  const browseBinary = async (target: keyof AppSettings) => {
    const selected = await window.ffmpegUI.selectBinary();
    if (!selected) return;
    updateSettings({ [target]: selected });
  };

  const saveAppSettings = async () => {
    setBusy((current) => ({ ...current, capabilities: true }));
    setError(null);
    try {
      const nextCapabilities = await window.ffmpegUI.saveSettings(settings);
      startTransition(() => {
        setCapabilities(nextCapabilities);
        setSettings(nextCapabilities.settings);
        setBusy((current) => ({ ...current, capabilities: false }));
      });
    } catch (err) {
      setBusy((current) => ({ ...current, capabilities: false }));
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const setAction = (action: ActionKind) => {
    setWorkflow((current) => ({
      ...current,
      action,
      outputName: action !== 'merge' && current.clips.length > 1 ? '' : current.outputName
    }));
  };

  const updateShrink = (patch: Partial<ShrinkSettings>) => {
    setWorkflow((current) => ({ ...current, shrink: { ...current.shrink, ...patch } }));
  };

  const updateConvert = (patch: Partial<ConvertSettings>) => {
    setWorkflow((current) => ({ ...current, convert: { ...current.convert, ...patch } }));
  };

  const updateMerge = (patch: Partial<MergeSettings>) => {
    setWorkflow((current) => ({ ...current, merge: { ...current.merge, ...patch } }));
  };

  const updateSplit = (patch: Partial<WorkflowState['split']>) => {
    setWorkflow((current) => ({ ...current, split: { ...current.split, ...patch } }));
  };

  const updateOutput = (patch: Partial<Pick<WorkflowState, 'outputDirectory' | 'outputName'>>) => {
    setWorkflow((current) => ({ ...current, ...patch }));
  };

  const setFlagEnabled = (flagName: string, enabled: boolean) => {
    setWorkflow((current) => {
      const existing = current.flags.find((flag) => flag.name === flagName);
      let flags: SelectedFlag[];

      if (existing) {
        flags = current.flags.map((flag) =>
          flag.name === flagName
            ? {
                ...flag,
                enabled
              }
            : flag
        );
      } else {
        flags = [...current.flags, { name: flagName, enabled, value: '' }];
      }

      return { ...current, flags };
    });
  };

  const setFlagValue = (flagName: string, value: string) => {
    setWorkflow((current) => ({
      ...current,
      flags: current.flags.some((flag) => flag.name === flagName)
        ? current.flags.map((flag) => (flag.name === flagName ? { ...flag, value } : flag))
        : [...current.flags, { name: flagName, enabled: false, value }]
    }));
  };

  const runWorkflow = async () => {
    setError(null);
    setBusy((current) => ({ ...current, run: true }));
    try {
      const snapshot = await window.ffmpegUI.runWorkflow(workflow);
      setJob(snapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'FFmpeg run failed.';
      setError(message);
      setJob((current) => ({ ...current, status: 'error', error: message }));
    } finally {
      setBusy((current) => ({ ...current, run: false }));
    }
  };

  const cancelWorkflow = async () => {
    await window.ffmpegUI.cancelWorkflow();
  };

  return {
    workflow,
    capabilities,
    preview,
    job,
    busy,
    error,
    settings,
    openFiles,
    openWorkbench,
    removeClip,
    clearClips,
    moveClip,
    selectOutputDirectory,
    setAction,
    updateShrink,
    updateConvert,
    updateMerge,
    updateSplit,
    updateOutput,
    updateSettings,
    browseBinary,
    saveAppSettings,
    setFlagEnabled,
    setFlagValue,
    runWorkflow,
    cancelWorkflow
  };
};
