import { useQuery, useInfiniteQuery, keepPreviousData } from '@tanstack/react-query';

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

export const titleQuery = (id) => ({ queryKey: ['title', String(id)], queryFn: ({ signal }) => get(`/titles/${id}`, { signal }), staleTime: 60_000 });

export const useMeta = () => useQuery({ queryKey: ['meta'], queryFn: ({ signal }) => get('/meta', { signal }), staleTime: 60_000 });
export const useHome = () => useQuery({ queryKey: ['home'], queryFn: ({ signal }) => get('/home', { signal }), staleTime: 30_000, refetchInterval: 60_000 });
export const useNew = (range, section) =>
  useQuery({ queryKey: ['new', range, section], queryFn: ({ signal }) => get(`/new${qs({ range, section })}`, { signal }), placeholderData: keepPreviousData });
export const useSection = (slug) => useQuery({ queryKey: ['section', slug], queryFn: ({ signal }) => get(`/sections/${slug}`, { signal }) });
export const useSectionTitles = (slug, filters, opts = {}) =>
  useInfiniteQuery({
    queryKey: ['section-titles', slug, filters],
    queryFn: ({ pageParam, signal }) => get(`/sections/${slug}/titles${qs({ ...filters, cursor: pageParam })}`, { signal }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor || undefined,
    placeholderData: keepPreviousData,
    ...opts,
  });
export const useTitle = (id) => useQuery(titleQuery(id));
export const useSearch = (q, limit = 24) =>
  useQuery({
    queryKey: ['search', q, limit],
    queryFn: ({ signal }) => get(`/search${qs({ q, limit })}`, { signal }),
    enabled: q.trim().length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
export const useStatus = (fast) =>
  useQuery({ queryKey: ['status'], queryFn: ({ signal }) => get('/status', { signal }), refetchInterval: fast ? 2500 : 15_000 });
