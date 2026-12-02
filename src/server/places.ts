import 'server-only';
// Place suggestions from the open web without any LLM: Wikivoyage (travel guide) + Wikipedia for names.
// Used when Gemini is busy, so the assistant still suggests places on its own.
// Only destination names are sent to Wikimedia, never user data.

const UA = 'LenKeoPrototype/0.1 (contest demo)';
const TIMEOUT = 6_000;

import curated from '@/mocks/data/destinations.json';
import type { Category } from '@/domain/types';

export interface SuggestedPlace {
  name: string; kind: 'city' | 'destination' | 'sight' | 'curated'; url?: string;
  category: Category; estCostPerPerson: number; note?: string;
}

type CuratedPlace = { name: string; category: Category; estCostPerPerson: number; note?: string };
const CURATED = curated as unknown as { places: Record<string, CuratedPlace[]>; aliases: Record<string, string> };

/** Hand-picked suggestions for common destinations (works offline). */
export function curatedPlaces(destination: string): SuggestedPlace[] {
  // "Đà Nẵng, Việt Nam" / "Kraków, Ba Lan": try the whole name, then each part.
  for (const name of [destination, ...destination.split(',').map((x) => x.trim())]) {
    const lower = name.toLowerCase();
    const key = Object.keys(CURATED.places).find((k) => k.toLowerCase() === lower)
      ?? CURATED.aliases[Object.keys(CURATED.aliases).find((k) => k.toLowerCase() === lower) ?? ''];
    if (key) return CURATED.places[key].map((p) => ({ ...p, kind: 'curated' as const }));
  }
  return [];
}

async function api(host: string, params: Record<string, string>) {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', redirects: '1', origin: '*', ...params });
  const res = await fetch(`https://${host}/w/api.php?${qs}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`${host} ${res.status}`);
  return res.json();
}

/** "Ba Lan" → "Poland" via the Vietnamese Wikipedia page's English interlanguage link. */
async function englishTitle(viName: string): Promise<string> {
  try {
    const data = await api('vi.wikipedia.org', { action: 'query', titles: viName, prop: 'langlinks', lllang: 'en' });
    const page = data.query?.pages?.[0];
    return page?.langlinks?.[0]?.title ?? viName;
  } catch {
    return viName;
  }
}

/** English names → Vietnamese Wikipedia titles where they exist ("Warsaw" → "Warszawa"). */
async function vietnameseNames(names: string[]): Promise<Record<string, string>> {
  if (!names.length) return {};
  try {
    const data = await api('en.wikipedia.org', { action: 'query', titles: names.join('|'), prop: 'langlinks', lllang: 'vi', lllimit: '50' });
    const out: Record<string, string> = {};
    const back: Record<string, string> = {};
    for (const r of data.query?.redirects ?? []) back[r.to] = r.from;
    for (const n of data.query?.normalized ?? []) back[n.to] = back[n.to] ?? n.from;
    for (const p of data.query?.pages ?? []) {
      const vi = p.langlinks?.[0]?.title;
      if (vi) out[back[p.title] ?? p.title] = vi;
    }
    return out;
  } catch {
    return {};
  }
}

const linkName = (s: string) => s.replace(/^\[\[|\]\]$/g, '').split('|').pop()!.trim();

/** Bulleted "[[X]]" / {{marker|name=[[X]]}} entries of a "== Heading ==" section. */
function sectionEntries(wikitext: string, heading: string): string[] {
  const m = wikitext.match(new RegExp(`==\\s*${heading}\\s*==([\\s\\S]*?)(?:\\n==[^=]|$)`, 'i'));
  if (!m) return [];
  const out: string[] = [];
  for (const line of m[1].split('\n')) {
    if (!line.trim().startsWith('*')) continue;
    const clean = line.replace(/\[\[File:[^\]]*\]\]\]?\]?/gi, '');
    const marker = clean.match(/name=\s*(\[\[[^\]]+\]\]|[^|}]+)/i);
    const link = clean.match(/\[\[[^\]]+\]\]/);
    const raw = marker?.[1] ?? link?.[0];
    if (raw) out.push(raw.startsWith('[[') ? linkName(raw) : raw.trim());
  }
  return out;
}

/** {{see|name=…}} listings of a city page. */
function sightEntries(wikitext: string): string[] {
  const out: string[] = [];
  for (const m of wikitext.matchAll(/\{\{\s*(?:see|do)\s*\|[^}]*?name\s*=\s*([^|}\n]+)/gi)) {
    const name = m[1].replace(/\[\[|\]\]/g, '').trim();
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}

/** 2–4 places worth visiting at a destination, with source links. Empty when nothing is found. */
export async function suggestPlaces(destination: string, max = 3): Promise<SuggestedPlace[]> {
  const fromList = curatedPlaces(destination);
  if (fromList.length) return fromList.slice(0, max);
  const en = await englishTitle(destination.split(',')[0].trim());
  let data;
  try {
    data = await api('en.wikivoyage.org', { action: 'parse', page: en, prop: 'wikitext' });
  } catch {
    return [];
  }
  const page: string = data.parse?.title ?? en;
  const wikitext: string = data.parse?.wikitext ?? '';
  const pageUrl = `https://en.wikivoyage.org/wiki/${encodeURIComponent(page.replace(/ /g, '_'))}`;

  // City "see" listings mix in shops and rentals, so only use them when there is no destination list.
  const sights = sightEntries(wikitext);
  const cityList = sectionEntries(wikitext, 'Cities');
  let picked: { name: string; kind: SuggestedPlace['kind']; article: boolean }[];
  if (cityList.length < 2 && sights.length >= 2) {
    picked = sights.slice(0, max).map((name) => ({ name, kind: 'sight', article: false }));
  } else {
    const cities = sectionEntries(wikitext, 'Cities');
    const others = sectionEntries(wikitext, 'Other destinations');
    picked = [
      ...cities.slice(0, Math.max(1, max - 1)).map((name) => ({ name, kind: 'city' as const, article: true })),
      ...others.slice(0, 1).map((name) => ({ name, kind: 'destination' as const, article: true })),
    ].slice(0, max);
  }
  const vi = await vietnameseNames(picked.filter((p) => p.article).map((p) => p.name));
  return picked.map((p) => ({
    name: (vi[p.name] ?? p.name).replace(/\s*\([^)]*\)\s*$/, ''),
    kind: p.kind,
    category: 'tour' as Category,
    estCostPerPerson: 0, // the web gives no price; shown as "Chưa có giá dự kiến"
    url: p.article ? `https://en.wikivoyage.org/wiki/${encodeURIComponent(p.name.replace(/ /g, '_'))}` : pageUrl,
  }));
}
