import type {
  Achievement,
  Assignment,
  Lesson,
  Message,
  Plan,
  PointLog,
  PracticeLog,
  Resource,
  Review,
  Schedule,
  ScoreDimension,
  TagOption,
  TodayLesson,
  User,
} from './types';

const BASE = '/api';

/* ============================================================
   Token 管理
   ============================================================ */

const TOKEN_KEY = 'flute-lesson-token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/* ============================================================
   通用请求
   ============================================================ */

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

  if (res.status === 401) {
    setToken(null);
    window.dispatchEvent(new Event('auth:expired'));
    throw new ApiError('登录已过期', 401);
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const msg = data?.message ?? `请求失败（${res.status}）`;
    throw new ApiError(Array.isArray(msg) ? msg.join('、') : msg, res.status);
  }

  return data as T;
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body?: any) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) });
const patch = <T>(path: string, body?: any) =>
  request<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) });
const del = <T>(path: string) => request<T>(path, { method: 'DELETE' });

/* ============================================================
   API 分组
   ============================================================ */

export const api = {
  auth: {
    login: (username: string, password: string) =>
      post<{ token: string; user: User }>('/auth/login', { username, password }),
    quickLogin: (role: 'student' | 'teacher') =>
      post<{ token: string; user: User }>('/auth/quick-login', { role }),
    config: () => get<{ quickLogin: boolean }>('/auth/config'),
    me: () => get<User>('/auth/me'),
  },

  users: {
    partner: () => get<User>('/users/partner'),
    updateMe: (data: { displayName?: string; avatarColor?: string }) =>
      patch<User>('/users/me', data),
  },

  lessons: {
    list: (from?: string, to?: string) =>
      get<Lesson[]>(`/lessons${from && to ? `?from=${from}&to=${to}` : ''}`),
    today: () => get<TodayLesson[]>('/lessons/today'),
    get: (id: string) => get<Lesson>(`/lessons/${id}`),
    create: (data: Partial<Lesson>) => post<Lesson>('/lessons', data),
    update: (id: string, data: Partial<Lesson>) =>
      patch<Lesson>(`/lessons/${id}`, data),
    start: (id: string) => post<Lesson>(`/lessons/${id}/start`),
    end: (id: string) => post<Lesson>(`/lessons/${id}/end`),
    attendance: (id: string, attendance: 'attended' | 'missed') =>
      post<Lesson>(`/lessons/${id}/attendance`, { attendance }),
    remove: (id: string) => del<{ ok: boolean }>(`/lessons/${id}`),
    generateWeek: (weekStart?: string) =>
      post<Lesson[]>('/lessons/generate-week', { weekStart }),

    schedules: {
      list: () => get<Schedule[]>('/lessons/schedules'),
      create: (data: Partial<Schedule>) =>
        post<Schedule>('/lessons/schedules', data),
      update: (id: string, data: Partial<Schedule>) =>
        patch<Schedule>(`/lessons/schedules/${id}`, data),
      remove: (id: string) => del<{ ok: boolean }>(`/lessons/schedules/${id}`),
    },
  },

  reviews: {
    presets: () =>
      get<{ dimensions: ScoreDimension[]; tags: TagOption[] }>('/reviews/presets'),
    list: (from?: string, to?: string) =>
      get<Review[]>(
        `/reviews${from && to ? `?from=${from}&to=${to}` : ''}`,
      ),
    get: (id: string) => get<Review>(`/reviews/${id}`),
    create: (data: Partial<Review>) => post<Review>('/reviews', data),
    update: (id: string, data: Partial<Review>) =>
      patch<Review>(`/reviews/${id}`, data),
    acknowledge: (id: string) => post<Review>(`/reviews/${id}/acknowledge`),
    archive: (id: string) => post<Review>(`/reviews/${id}/archive`),
    remove: (id: string) => del<{ ok: boolean }>(`/reviews/${id}`),
    export: () => get<any>('/reviews/export'),
    import: (payload: any) =>
      post<{ imported: number; updated: number }>('/reviews/import', payload),
  },

  messages: {
    list: () => get<Message[]>('/messages'),
    unreadCount: () => get<{ count: number }>('/messages/unread-count'),
    send: (content: string) => post<Message>('/messages', { content }),
    markRead: () => post<{ ok: boolean }>('/messages/mark-read'),
    pin: (id: string, pinned: boolean) =>
      patch<{ ok: boolean }>(`/messages/${id}/pin`, { pinned }),
    remove: (id: string) => del<{ ok: boolean }>(`/messages/${id}`),
  },

  assignments: {
    list: () => get<Assignment[]>('/assignments'),
    create: (data: Partial<Assignment>) => post<Assignment>('/assignments', data),
    status: (id: string, status: 'pending' | 'done') =>
      patch<Assignment>(`/assignments/${id}/status`, { status }),
    markSeen: (id: string) => post<Assignment>(`/assignments/${id}/seen`),
    remove: (id: string) => del<{ ok: boolean }>(`/assignments/${id}`),
    practiceList: (from?: string, to?: string) =>
      get<PracticeLog[]>(
        `/assignments/practice${from && to ? `?from=${from}&to=${to}` : ''}`,
      ),
    recordPractice: (data: {
      date: string;
      minutes: number;
      note?: string;
      assignmentId?: string | null;
    }) => post<PracticeLog>('/assignments/practice', data),
    updatePractice: (
      id: string,
      data: { minutes?: number; note?: string; date?: string },
    ) => patch<PracticeLog>(`/assignments/practice/${id}`, data),
    removePractice: (id: string) =>
      del<{ ok: boolean }>(`/assignments/practice/${id}`),
  },

  plans: {
    list: () => get<Plan[]>('/plans'),
    create: (data: Partial<Plan>) => post<Plan>('/plans', data),
    update: (id: string, data: Partial<Plan>) => patch<Plan>(`/plans/${id}`, data),
    remove: (id: string) => del<{ ok: boolean }>(`/plans/${id}`),
  },

  resources: {
    list: (kind?: string) => get<Resource[]>(`/resources${kind ? `?kind=${kind}` : ''}`),
    get: (id: string) => get<Resource>(`/resources/${id}`),
    create: (data: Partial<Resource>) => post<Resource>('/resources', data),
    update: (id: string, data: Partial<Resource>) =>
      patch<Resource>(`/resources/${id}`, data),
    remove: (id: string) => del<{ ok: boolean }>(`/resources/${id}`),
    export: () => get<any>('/resources/export'),
    import: (payload: any) => post<{ imported: number }>('/resources/import', payload),
  },

  gamification: {
    achievements: () =>
      get<{ points: number; streak: number; achievements: Achievement[] }>(
        '/gamification/achievements',
      ),
    logs: () => get<PointLog[]>('/gamification/logs'),
    checkIn: () => post<any>('/gamification/check-in'),
  },

  ai: {
    status: () =>
      get<{ provider: string; hasRemoteAI: boolean; hint: string }>('/ai/status'),
    suggest: (body: any) =>
      post<{ text: string; source: string }>('/ai/suggest', body),
  },
};

/* ============================================================
   SSE 流式生成评语
   ============================================================ */

export async function streamSuggestion(
  body: any,
  onChunk: (chunk: string) => void,
): Promise<{ text: string; source: string }> {
  const token = getToken();
  const res = await fetch(`${BASE}/ai/suggest/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) throw new ApiError(`请求失败（${res.status}）`, res.status);
  if (!res.body) throw new ApiError('浏览器不支持流式响应', 0);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  let source = 'template';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const line = part.split('\n').find((l) => l.startsWith('data:'));
      if (!line) continue;

      try {
        const payload = JSON.parse(line.slice(5).trim());
        if (payload.chunk) {
          full += payload.chunk;
          onChunk(payload.chunk);
        }
        if (payload.done) {
          source = payload.source ?? 'template';
          full = payload.text ?? full;
        }
      } catch {
        // 忽略解析失败的片段，继续读
      }
    }
  }

  return { text: full, source };
}

/* ============================================================
   文件下载
   ============================================================ */

export function downloadJson(filename: string, data: any) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
