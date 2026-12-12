/**
 * FreeSeak Image Studio — the storage service (v1.15.01, Core completion).
 *
 * The session-scoped registry for generated BLOBS: batch outputs, print
 * sheets, favicon packs, preview thumbnails. The asset manager owns the
 * ONE source image; this service owns everything the studio PRODUCES.
 *
 * Privacy contract: entries live in tab memory only — no localStorage,
 * no IndexedDB, no caching. Closing the tab erases everything; the
 * close-document flow calls clear() so a new document never inherits
 * the old one's outputs. A byte budget (default 256 MB) is tracked so a
 * long batch fails honestly instead of silently exhausting the tab.
 */

export interface StorageEntry<T extends Blob = Blob> {
  key: string;
  blob: T;
  bytes: number;
  meta: Record<string, string>;
  createdAt: number;
}

export type StorageBudgetExceeded = (_bytes: number, _budget: number) => void;

export const DEFAULT_STORAGE_BUDGET_BYTES = 256 * 1024 * 1024;

export class SessionStorageService {
  private entries = new Map<string, StorageEntry>();
  private listeners = new Set<(_entries: StorageEntry[]) => void>();
  private budgetHandlers = new Set<StorageBudgetExceeded>();

  private budgetBytes: number;

  constructor(budgetBytes: number = DEFAULT_STORAGE_BUDGET_BYTES) {
    this.budgetBytes = budgetBytes;
  }

  /** register a blob; returns false when the budget would be exceeded */
  put(key: string, blob: Blob, meta: Record<string, string> = {}): boolean {
    if (this.entries.has(key)) this.delete(key);
    const bytes = blob.size;
    if (this.bytesUsed() + bytes > this.budgetBytes) {
      for (const handler of [...this.budgetHandlers]) {
        try {
          handler(this.bytesUsed() + bytes, this.budgetBytes);
        } catch {
          /* a broken handler never blocks the put */
        }
      }
      return false;
    }
    this.entries.set(key, { key, blob, bytes, meta, createdAt: Date.now() });
    this.emit();
    return true;
  }

  get<T extends Blob = Blob>(key: string): StorageEntry<T> | null {
    return (this.entries.get(key) as StorageEntry<T> | undefined) ?? null;
  }

  delete(key: string): void {
    if (this.entries.delete(key)) this.emit();
  }

  list(): StorageEntry[] {
    return [...this.entries.values()].map((e) => ({ ...e }));
  }

  bytesUsed(): number {
    let total = 0;
    for (const entry of this.entries.values()) total += entry.bytes;
    return total;
  }

  budget(): number {
    return this.budgetBytes;
  }

  /** subscribe to the entry list (the batch panel's result table) */
  subscribe(listener: (_entries: StorageEntry[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.list());
    return () => {
      this.listeners.delete(listener);
    };
  }

  onBudgetExceeded(handler: StorageBudgetExceeded): () => void {
    this.budgetHandlers.add(handler);
    return () => {
      this.budgetHandlers.delete(handler);
    };
  }

  /** erase everything — called on document close and on session teardown */
  clear(): void {
    if (this.entries.size === 0) return;
    this.entries.clear();
    this.emit();
  }

  private emit(): void {
    const snapshot = this.list();
    for (const listener of [...this.listeners]) {
      try {
        listener(snapshot);
      } catch {
        /* a broken subscriber never breaks the service */
      }
    }
  }
}
