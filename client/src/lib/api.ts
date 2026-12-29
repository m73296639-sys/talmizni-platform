import {
  enqueueMutation,
  getCacheItem,
  getOfflineBundle,
  getPendingMutations,
  PendingMutation,
  removeMutation,
  saveCacheItem,
} from './offlineDb';

import { handleStaticFallback } from './staticEngine';

const TOKEN_KEY = 'talmizni_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function makeMutationId(): string {
  return `mut-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { cacheKey?: string } = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const apiBase = `${import.meta.env.BASE_URL}api`.replace(/\/+/g, '/');
    const res = await fetch(`${apiBase}${path}`, { ...options, headers });
    const ct = res.headers.get('content-type') || '';
    if (res.status === 404 || !ct.includes('application/json')) {
      return (await handleStaticFallback(path, options)) as T;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'حدث خطأ في الاتصال بالخادم');
    }
    if (options.cacheKey && (!options.method || options.method === 'GET')) {
      await saveCacheItem(options.cacheKey, data);
    }
    return data as T;
  } catch (err) {
    // Offline fallback for GET requests
    if (!options.method || options.method === 'GET') {
      if (options.cacheKey) {
        const cached = await getCacheItem<T>(options.cacheKey);
        if (cached) return cached;
      }
      const bundle = await getOfflineBundle();
      if (bundle) {
        if (path.startsWith('/bible/books') && bundle.books) return { books: bundle.books } as T;
        if (path.startsWith('/bible/chapter/')) {
          const parts = path.split('/');
          const bookId = parts[3];
          const ch = Number(parts[4]);
          const books = (bundle.books as Array<{ id: string }>) || [];
          const book = books.find((b) => b.id === bookId);
          const chapters = (bundle.chapters as Record<string, Record<number, unknown[]>>) || {};
          return { book, chapter: ch, verses: chapters[bookId]?.[ch] || [], highlights: [] } as T;
        }
        if (path.startsWith('/plans') && bundle.plans) {
          return { plans: bundle.plans, myProgress: bundle.myProgress || [], groupStats: {} } as T;
        }
        if (path.startsWith('/posts') && bundle.posts) {
          return { posts: bundle.posts } as T;
        }
        if (path.startsWith('/quizzes') && bundle.quizzes) {
          const quizzes = (bundle.quizzes as Array<{ id: string }>).map((q) => ({
            ...q,
            questions: ((bundle.quizQuestions as Array<{ quiz_id: string }>) || []).filter((qq) => qq.quiz_id === q.id),
            myAttempts: [],
          }));
          return { quizzes } as T;
        }
        if (path.startsWith('/memorize') && bundle.memorizeChallenges) {
          return { challenges: bundle.memorizeChallenges, progress: [] } as T;
        }
        if (path.startsWith('/journal') && bundle.journal) {
          return { entries: bundle.journal } as T;
        }
        if (path.startsWith('/meetings') && bundle.meetings) {
          return { meetings: bundle.meetings } as T;
        }
      }
    }
    throw err;
  }
}

export async function queueOfflineAction(
  type: PendingMutation['type'],
  payload: Record<string, unknown>
): Promise<string> {
  const id = makeMutationId();
  await enqueueMutation({
    id,
    type,
    payload,
    createdAt: new Date().toISOString(),
  });
  return id;
}

export async function syncPendingQueue(): Promise<{ synced: number; failed: number }> {
  const queue = await getPendingMutations();
  if (queue.length === 0) return { synced: 0, failed: 0 };

  const res = await apiFetch<{ results: Array<{ id: string; status: string }> }>('/sync/push', {
    method: 'POST',
    body: JSON.stringify({ mutations: queue }),
  });

  let synced = 0;
  let failed = 0;
  for (const r of res.results) {
    if (r.status === 'synced') {
      await removeMutation(r.id);
      synced++;
    } else {
      failed++;
    }
  }
  return { synced, failed };
}
