// Streaming services: one clean list instead of TMDB's many variants
// ("HBO Max Amazon Channel", "Paramount Plus Premium", ...), plus links to
// start watching.
//
// Links open the service's own search page for the title. On a phone that
// usually opens the app if it's installed. Where a service has no reliable
// search URL we fall back to JustWatch, which links to the exact title.
import type { StreamingProvider } from "@/lib/titles";

export type ServiceId =
  | "netflix"
  | "prime"
  | "disney"
  | "apple"
  | "max"
  | "hulu"
  | "paramount"
  | "peacock";

type Service = {
  id: ServiceId;
  name: string;
  match: RegExp;
  search?: (q: string) => string;
};

export const SERVICES: Service[] = [
  {
    id: "netflix",
    name: "Netflix",
    match: /netflix/i,
    search: (q) => `https://www.netflix.com/search?q=${q}`,
  },
  {
    id: "prime",
    name: "Prime Video",
    match: /amazon prime|prime video/i,
    search: (q) => `https://www.amazon.com/s?k=${q}&i=instant-video`,
  },
  {
    id: "disney",
    name: "Disney+",
    match: /disney/i,
    search: (q) => `https://www.disneyplus.com/search?q=${q}`,
  },
  {
    id: "apple",
    name: "Apple TV+",
    match: /^apple tv/i,
    search: (q) => `https://tv.apple.com/search?term=${q}`,
  },
  { id: "max", name: "Max", match: /^(hbo )?max\b|^hbo/i },
  {
    id: "hulu",
    name: "Hulu",
    match: /hulu/i,
    search: (q) => `https://www.hulu.com/search?q=${q}`,
  },
  { id: "paramount", name: "Paramount+", match: /paramount/i },
  { id: "peacock", name: "Peacock", match: /peacock/i },
];

const byId = new Map(SERVICES.map((s) => [s.id, s]));
export const serviceName = (id: ServiceId) => byId.get(id)?.name ?? id;

// "HBO Max Amazon Channel" -> "max". Unknown/minor services -> null.
export function serviceOf(providerName: string): ServiceId | null {
  const base = providerName
    .replace(/\s+(amazon|apple tv|roku( premium)?)\s+channel$/i, "")
    .replace(/\s+(premium|essential|with ads|standard with ads|basic with ads)$/i, "")
    .trim();
  return SERVICES.find((s) => s.match.test(base))?.id ?? null;
}

// The distinct big services a title streams on, in list order.
export function servicesFor(streaming: StreamingProvider[]): ServiceId[] {
  const found = new Set<ServiceId>();
  for (const p of streaming) {
    const id = serviceOf(p.provider);
    if (id) found.add(id);
  }
  return SERVICES.filter((s) => found.has(s.id)).map((s) => s.id);
}

export function watchUrl(id: ServiceId, title: string, year?: number | null) {
  const q = encodeURIComponent(title);
  return byId.get(id)?.search?.(q) ?? justWatchUrl(title, year);
}

export function justWatchUrl(title: string, year?: number | null) {
  return `https://www.justwatch.com/us/search?q=${encodeURIComponent(year ? `${title} ${year}` : title)}`;
}

export const SERVICE_IDS = SERVICES.map((s) => s.id);
