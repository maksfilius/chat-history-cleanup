/** Successful PDFs a free installation gets in total. There is no daily reset. */
export const FREE_PDF_TOTAL = 3;

/** Separate rights rather than plan names, so a purchase keeps its rights when plans change. */
export type Grant = 'pdf.unlimited' | 'bulk.zip';

interface Ledger {
  /** Jobs that produced a saved file. */
  used: string[];
  /** Jobs that hold a slot while they run. */
  reserved: string[];
  /** Jobs that ended without a result, not yet shown to the user. */
  interrupted: number;
}

export interface QuotaDeps {
  read(): Promise<unknown>;
  write(ledger: Ledger): Promise<void>;
  /** Runs one call at a time across all tabs. */
  exclusive<T>(work: () => Promise<T>): Promise<T>;
  /** False once the tab running this job is gone. */
  isRunning(jobId: string): Promise<boolean>;
  grants(): Promise<readonly Grant[]>;
}

export interface QuotaStatus { remaining: number; grants: readonly Grant[]; interrupted: number }

const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

export type Quota = ReturnType<typeof createQuota>;
export function createQuota(deps: QuotaDeps) {
  /** Loads the ledger, returns slots of jobs that died, and saves what `change` did.
   * `caller` is the job asking, so it is alive by definition. */
  const update = <T>(change: (ledger: Ledger) => Promise<T> | T, caller?: string) => deps.exclusive(async () => {
    const raw = (await deps.read() ?? {}) as Partial<Record<keyof Ledger, unknown>>;
    const ledger: Ledger = {
      used: strings(raw.used), reserved: [], interrupted: typeof raw.interrupted === 'number' ? raw.interrupted : 0,
    };
    for (const id of strings(raw.reserved)) {
      if (id === caller || await deps.isRunning(id)) ledger.reserved.push(id);
      else ledger.interrupted++;
    }
    const result = await change(ledger);
    await deps.write(ledger);
    return result;
  });
  const left = (l: Ledger) => Math.max(0, FREE_PDF_TOTAL - l.used.length - l.reserved.length);
  const without = (ids: string[], id: string) => ids.filter((x) => x !== id);

  return {
    status: () => update(async (l): Promise<QuotaStatus> => {
      const grants = await deps.grants();
      const { interrupted } = l;
      l.interrupted = 0;
      return { remaining: grants.includes('pdf.unlimited') ? Infinity : left(l), grants, interrupted };
    }),
    /** Takes a slot before rendering. False: the free exports are used up. */
    reserve: (jobId: string) => update(async (l) => {
      if ((await deps.grants()).includes('pdf.unlimited') || l.used.includes(jobId) || l.reserved.includes(jobId)) return true;
      if (left(l) === 0) return false;
      l.reserved.push(jobId);
      return true;
    }, jobId),
    /** The file was saved. Safe to repeat; a job without a slot (Pro) costs nothing. */
    commit: (jobId: string) => update((l) => {
      if (!l.reserved.includes(jobId)) return;
      l.reserved = without(l.reserved, jobId);
      l.used.push(jobId);
    }, jobId),
    release: (jobId: string) => update((l) => { l.reserved = without(l.reserved, jobId); }, jobId),
  };
}
