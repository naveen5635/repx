import { useEffect, useState } from 'react';

/** One entry of the bundled exercise library (free-exercise-db, public domain). */
export interface LibraryExercise {
  id: string;
  name: string;
  category: string | null;
  equipment: string | null;
  level: string | null;
  force: string | null;
  mechanic: string | null;
  primary: string[];
  secondary: string[];
  steps: string[];
  frames: number;
}

export const LIBRARY_CREDIT = 'Exercise instructions and images: free-exercise-db (public domain, Unlicense)';

export const frameUrl = (id: string, n: number) => `/exercise-media/${id}/${n}.webp`;

let cache: LibraryExercise[] | null = null;
let pending: Promise<LibraryExercise[]> | null = null;

/** Loads the library on first use. It is a separate, precached chunk, so it also works offline. */
export function loadLibrary(): Promise<LibraryExercise[]> {
  if (cache) return Promise.resolve(cache);
  pending ??= import('../data/exercise-library.json').then((m) => {
    cache = (m.default as { exercises: LibraryExercise[] }).exercises;
    return cache;
  });
  return pending;
}

export function useLibrary(): LibraryExercise[] | null {
  const [list, setList] = useState<LibraryExercise[] | null>(cache);
  useEffect(() => {
    if (cache) return;
    let alive = true;
    loadLibrary()
      .then((l) => alive && setList(l))
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, []);
  return list;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export interface LibraryFilter {
  query?: string;
  muscle?: string;
  equipment?: string;
}

/** Every word of the query must appear in the name, muscles or equipment. Name matches rank first. */
export function searchLibrary(list: LibraryExercise[], { query = '', muscle = '', equipment = '' }: LibraryFilter): LibraryExercise[] {
  const words = norm(query).split(' ').filter(Boolean);
  const scored: { e: LibraryExercise; score: number }[] = [];
  for (const e of list) {
    if (muscle && !e.primary.includes(muscle) && !e.secondary.includes(muscle)) continue;
    if (equipment && (e.equipment ?? 'none') !== equipment) continue;
    if (!words.length) {
      scored.push({ e, score: 0 });
      continue;
    }
    const name = norm(e.name);
    const extra = norm([...e.primary, ...e.secondary, e.equipment ?? ''].join(' '));
    if (!words.every((w) => name.includes(w) || extra.includes(w))) continue;
    let score = words.filter((w) => name.includes(w)).length * 10;
    if (name.startsWith(words[0])) score += 5;
    if (name === words.join(' ')) score += 50;
    scored.push({ e, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name)).map((x) => x.e);
}

export function findByName(list: LibraryExercise[], name: string): LibraryExercise | undefined {
  const n = norm(name);
  return list.find((e) => norm(e.name) === n);
}

export const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export function facetValues(list: LibraryExercise[]) {
  const muscles = new Set<string>();
  const equipment = new Set<string>();
  for (const e of list) {
    e.primary.forEach((m) => muscles.add(m));
    equipment.add(e.equipment ?? 'none');
  }
  return { muscles: [...muscles].sort(), equipment: [...equipment].sort() };
}
