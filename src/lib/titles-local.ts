import { uid } from "@/lib/utils";
import type { Title } from "@/lib/titles";

const KEY = "mv:titles:v1";

function isBrowser() {
  return typeof window !== "undefined";
}

export function readLocal(): Title[] {
  if (!isBrowser()) return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as Title[]) : [];
  } catch {
    return [];
  }
}

export function writeLocal(arr: Title[]) {
  if (!isBrowser()) return;
  localStorage.setItem(KEY, JSON.stringify(arr));
}

export function clearLocal() {
  if (!isBrowser()) return;
  localStorage.removeItem(KEY);
}

export function addLocalFromMeta(meta: any): Title {
  const now = new Date().toISOString();
  const row: Title = {
    id: uid(),
    user_id: null,
    created_at: now,
    updated_at: now,
    watched_at: null,
    my_rating: null,
    priority: 5,
    status: "Watchlist",
    recommended_by: null,
    notes: null,
    ...meta,
  } as Title;

  const existing = readLocal();
  // Avoid duplicates by (tmdb_id, media_type)
  const dup = existing.find((t) => t.tmdb_id === row.tmdb_id && t.media_type === row.media_type);
  if (dup) return dup;
  writeLocal([row, ...existing]);
  return row;
}

export function updateLocal(id: string, patch: Partial<Title>): Title | null {
  const arr = readLocal();
  const idx = arr.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  const prev = arr[idx];
  const next: Title = { ...prev, ...patch, updated_at: new Date().toISOString() } as Title;

  // Replicate the watched_at trigger client-side
  if (!next.watched_at) {
    const ratedNow = prev.my_rating == null && next.my_rating != null;
    const watchedNow = prev.status !== "Watched" && next.status === "Watched";
    if (ratedNow || watchedNow) {
      next.watched_at = new Date().toISOString();
    }
  }
  arr[idx] = next;
  writeLocal(arr);
  return next;
}

export function deleteLocal(id: string) {
  writeLocal(readLocal().filter((t) => t.id !== id));
}

export function findLocal(id: string): Title | null {
  return readLocal().find((t) => t.id === id) ?? null;
}
