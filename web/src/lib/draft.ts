import { clear, createStore, get, set } from 'idb-keyval';
import { withDefaults } from './defaults';
import type { FilesState } from './documents';
import type { FormValues, Receipt } from './types';

// Answers are kept in localStorage and documents in IndexedDB, so a dropped connection,
// a dead battery or a closed tab never loses the family's work. Nothing leaves the
// device until the application is submitted.

const DRAFT_KEY = 'ignite-application-draft-v1';
const RECEIPT_KEY = 'ignite-application-receipt';
const filesStore = typeof indexedDB === 'undefined' ? null : createStore('ignite-portal', 'documents');

export interface Draft {
  values: FormValues;
  step: number;
  furthest: number;
  savedAt: string;
}

export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Draft>;
    return {
      values: withDefaults(parsed.values),
      step: Number(parsed.step) || 0,
      furthest: Number(parsed.furthest) || 0,
      savedAt: String(parsed.savedAt ?? ''),
    };
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function hasDraft(): boolean {
  try {
    return localStorage.getItem(DRAFT_KEY) !== null;
  } catch {
    return false;
  }
}

export async function loadDraftFiles(): Promise<FilesState> {
  if (!filesStore) return {};
  try {
    return ((await get('files', filesStore)) as FilesState | undefined) ?? {};
  } catch {
    return {};
  }
}

export async function saveDraftFiles(files: FilesState): Promise<void> {
  if (!filesStore) return;
  try {
    await set('files', files, filesStore);
  } catch {
    /* Storage full or unavailable: the files stay in memory for this visit. */
  }
}

export async function clearDraft(): Promise<void> {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
  if (filesStore) await clear(filesStore).catch(() => undefined);
}

export function saveReceipt(receipt: Receipt): void {
  try {
    sessionStorage.setItem(RECEIPT_KEY, JSON.stringify(receipt));
  } catch {
    /* ignore */
  }
}

export function loadReceipt(): Receipt | null {
  try {
    const raw = sessionStorage.getItem(RECEIPT_KEY);
    return raw ? (JSON.parse(raw) as Receipt) : null;
  } catch {
    return null;
  }
}
