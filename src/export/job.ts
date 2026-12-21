import { MIME, safeFilename, validateOutput } from './output.ts';
import type { Render } from './batch.ts';
import type { ExportPlan } from './plan.ts';
import type { Quota } from './quota.ts';

export type Stage = 'preparing' | 'rendering' | 'validating' | 'downloading';
export interface Report {
  status: 'completed' | 'failed' | 'cancelled' | 'limit';
  filename: string;
  warnings: string[];
  error?: string;
}

export interface JobDeps {
  quota: Quota;
  render: Render;
  /** Resolves only when the browser confirms the file is saved; rejects with AbortError if the user cancels. */
  deliver(bytes: Uint8Array, filename: string, mime: string, signal: AbortSignal): Promise<void>;
}

/** One chat to one file. A free PDF is counted only after the file is saved. */
export async function runExport(
  plan: ExportPlan, { quota, render, deliver }: JobDeps, signal: AbortSignal, onStage: (stage: Stage) => void = () => {},
): Promise<Report> {
  const counted = plan.format === 'pdf';
  const report = { filename: safeFilename(plan.conversation.title, plan.format), warnings: [] as string[] };
  onStage('preparing');
  if (counted && !await quota.reserve(plan.jobId)) return { ...report, status: 'limit' };
  try {
    signal.throwIfAborted();
    onStage('rendering');
    const { bytes, warnings } = await render(plan, signal);
    report.warnings = warnings;
    signal.throwIfAborted();
    onStage('validating');
    validateOutput(plan.format, bytes);
    onStage('downloading');
    await deliver(bytes, report.filename, MIME[plan.format], signal);
  } catch (error) {
    if (counted) await quota.release(plan.jobId);
    const cancelled = error instanceof DOMException && error.name === 'AbortError';
    return { ...report, status: cancelled ? 'cancelled' : 'failed', error: error instanceof Error ? error.message : String(error) };
  }
  // The user has the file. If counting fails, the slot is returned later: an error in their favour.
  if (counted) await quota.commit(plan.jobId).catch(() => {});
  return { ...report, status: 'completed' };
}
