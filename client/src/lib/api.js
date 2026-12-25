import { useQuery, useInfiniteQuery, keepPreviousData } from '@tanstack/react-query';
import { staticSource } from './static.js';

/** true on the public site (GitHub Pages): data comes from pre-built JSON instead of the API. */
export const STATIC = import.meta.env.VITE_STATIC === '1';

export async function get(path, { signal } = {}) {
  const res = await fetch(`/api/v1${path}`, { signal, headers: { accept: 'application/json' } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}
export async function post(path) {
  const res = await fetch(`/api/v1${path}`, { method: 'POST' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};

// One data source interface, two implementations.
const apiSource = {
  meta: (signal) => get('/meta', { signal }),
  home: (signal) => get('/home', { signal }),
  newItems: (range, section, signal) => get(`/new${qs({ range, section })}`, { signal }),
  section: (slug, signal) => get(`/sections/${slug}`, { signal }),
  sectionTitles: (slug, filters, cursor, signal) => get(`/sections/${slug}/titles${qs({ ...filters, cursor })}`, { signal }),
  title: (id, signal) => get(`/titles/${id}`, { signal }),
  search: (q, limit, signal) => get(`/search${qs({ q, limit })}`, { signal }),
  status: (signal) => get('/status', { signal }),
  live: (signal) => get('/live', { signal }),
};
const src = STATIC ? staticSource : apiSource;

export const titleQuery = (id) => ({ queryKey: ['title', String(id)], queryFn: ({ signal }) => src.title(id, signal), staleTime: 60_000 });

export const useMeta = () => useQuery({ queryKey: ['meta'], queryFn: ({ signal }) => src.meta(signal), staleTime: 60_000 });
export const useHome = () => useQuery({ queryKey: ['home'], queryFn: ({ signal }) => src.home(signal), staleTime: 30_000, refetchInterval: STATIC ? false : 60_000 });
export const useNew = (range, section) =>
  useQuery({ queryKey: ['new', range, section], queryFn: ({ signal }) => src.newItems(range, section, signal), placeholderData: keepPreviousData });
export const useSection = (slug) => useQuery({ queryKey: ['section', slug], queryFn: ({ signal }) => src.section(slug, signal) });
export const useSectionTitles = (slug, filters, opts = {}) =>
  useInfiniteQuery({
    queryKey: ['section-titles', slug, filters],
    queryFn: ({ pageParam, signal }) => (STATIC ? src.sectionTitles(slug, filters, pageParam || 0) : src.sectionTitles(slug, filters, pageParam, signal)),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
    ...opts,
  });
/** A few newest titles of a section, for rails (Group pages). */
export function useSectionPreview(slug) {
  const home = useQuery({ queryKey: ['home'], queryFn: ({ signal }) => src.home(signal), enabled: STATIC, staleTime: 30_000 });
  const live = useSectionTitles(slug, { sort: 'new', limit: 24 }, { enabled: !STATIC });
  if (STATIC) return { items: home.data?.spotlight?.[slug] || [], isLoading: home.isLoading };
  return { items: live.data?.pages[0]?.items || [], isLoading: live.isLoading };
}
export const useTitle = (id) => useQuery(titleQuery(id));
/** API mode returns related cards inline; the static site stores ids and resolves them here. */
export function useRelated(related) {
  const ids = Array.isArray(related) && typeof related[0] === 'number' ? related : null;
  const q = useQuery({ queryKey: ['related', ids], queryFn: () => staticSource.related(ids), enabled: Boolean(ids), staleTime: Infinity });
  return ids ? q.data || [] : related || [];
}
export const useSearch = (q, limit = 24) =>
  useQuery({
    queryKey: ['search', q, limit],
    queryFn: ({ signal }) => src.search(q, limit, signal),
    enabled: q.trim().length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
export const useLive = () => useQuery({ queryKey: ['live'], queryFn: ({ signal }) => src.live(signal), staleTime: 10 * 60_000 });
export const useStatus = (fast) =>
  useQuery({ queryKey: ['status'], queryFn: ({ signal }) => src.status(signal), refetchInterval: STATIC ? false : fast ? 2500 : 15_000 });
