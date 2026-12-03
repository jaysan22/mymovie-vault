// Party Swipe: shared types and pure helpers (no React, no network).
//
// How it works: everyone in a party joins the same Supabase Realtime channel
// ("party:CODE"). Nothing is stored in the database. The host's device holds
// the deck and sends it to people who join; votes are broadcast to everyone.
import {
  streamingOf,
  titleKey,
  type DiscoverItem,
  type StreamingProvider,
  type TitleListItem,
} from "@/lib/titles";
import { uid } from "@/lib/utils";

export type Vote = "yes" | "no" | "pass";

export type PartyCard = {
  key: string; // "movie-123"
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  year: number | null;
  poster_path: string | null;
  runtime_minutes: number | null;
  genres: string[];
  rating: number | null;
  overview: string | null;
  streaming: StreamingProvider[];
  recommended_by: string | null;
};

export type Member = { id: string; name: string };

export type PartyPhase = "lobby" | "swiping" | "results";

export type PartyState = {
  hostId: string;
  deckLabel: string;
  phase: PartyPhase;
  deck: PartyCard[];
  // votes[memberId][cardKey]
  votes: Record<string, Record<string, Vote>>;
  createdAt: number;
};

// Avatars are initials on a muted colour picked from the member id, so the
// same person always gets the same colour on every phone.
const AVATAR_COLORS = [
  "#7c8cf5", // periwinkle
  "#5fb8a5", // sage
  "#d98b6a", // terracotta
  "#c58bd6", // lilac
  "#e0b862", // amber
  "#6aa9d9", // sky
  "#d9768f", // rose
  "#9bb56a", // olive
];

export function memberColor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

// ---------- Room codes ----------

// No 0/O or 1/I so codes are easy to read out loud.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newCode(length = 5) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function normalizeCode(input: string) {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

// ---------- Who am I (remembered on this device) ----------

const ME_KEY = "mv:party:me";

export function loadMe(): Member & { named: boolean } {
  try {
    const saved = JSON.parse(localStorage.getItem(ME_KEY) || "null");
    if (saved?.id) return { id: saved.id, name: saved.name ?? "", named: !!saved.name };
  } catch {
    /* ignore */
  }
  const me = { id: uid(), name: "" };
  saveMe(me);
  return { ...me, named: false };
}

export function saveMe(me: Member) {
  try {
    localStorage.setItem(ME_KEY, JSON.stringify({ id: me.id, name: me.name }));
  } catch {
    /* ignore */
  }
}

// ---------- Host state (so a refresh doesn't end the party) ----------

const hostKey = (code: string) => `mv:party:host:${code}`;
const HOST_TTL = 12 * 60 * 60_000;

export function saveHostState(code: string, state: PartyState) {
  try {
    localStorage.setItem(hostKey(code), JSON.stringify(state));
  } catch {
    /* storage full: party still works, just not across refreshes */
  }
}

export function loadHostState(code: string): PartyState | null {
  try {
    const s = JSON.parse(localStorage.getItem(hostKey(code)) || "null") as PartyState | null;
    if (!s || Date.now() - s.createdAt > HOST_TTL) return null;
    return s;
  } catch {
    return null;
  }
}

// ---------- Building a deck ----------

export function cardFromTitle(t: TitleListItem, overview: string | null = null): PartyCard {
  return {
    key: titleKey(t),
    tmdb_id: t.tmdb_id,
    media_type: t.media_type as "movie" | "tv",
    title: t.title,
    year: t.year,
    poster_path: t.poster_path,
    runtime_minutes: t.runtime_minutes,
    genres: t.genres ?? [],
    rating: t.imdb_rating,
    overview,
    streaming: streamingOf(t).slice(0, 4),
    recommended_by: t.recommended_by,
  };
}

export function cardFromDiscover(d: DiscoverItem): PartyCard {
  return {
    key: titleKey(d),
    tmdb_id: d.tmdb_id,
    media_type: d.media_type,
    title: d.title,
    year: d.year,
    poster_path: d.poster_path,
    runtime_minutes: null,
    genres: d.genres,
    rating: d.vote_average,
    overview: d.overview,
    streaming: [],
    recommended_by: null,
  };
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- Results ----------

export type CardResult = {
  card: PartyCard;
  yes: string[]; // member ids
  no: string[];
  pass: string[];
  match: boolean; // every member said yes
};

export function tally(state: PartyState, memberIds: string[]): CardResult[] {
  const voters = memberIds.length ? memberIds : Object.keys(state.votes);
  const rows = state.deck.map((card) => {
    const r: CardResult = { card, yes: [], no: [], pass: [], match: false };
    for (const [memberId, votes] of Object.entries(state.votes)) {
      const v = votes[card.key];
      if (v) r[v].push(memberId);
    }
    r.match = voters.length > 1 && voters.every((id) => state.votes[id]?.[card.key] === "yes");
    return r;
  });
  return rows.sort(
    (a, b) =>
      Number(b.match) - Number(a.match) ||
      b.yes.length - a.yes.length ||
      a.no.length - b.no.length ||
      (b.card.rating ?? 0) - (a.card.rating ?? 0),
  );
}

export function votedCount(state: PartyState, memberId: string) {
  const mine = state.votes[memberId] ?? {};
  return state.deck.filter((c) => mine[c.key]).length;
}
