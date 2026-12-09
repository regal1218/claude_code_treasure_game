// Thin client for the SQLite-backed API in server/index.mjs (proxied via Vite at /api).
const TOKEN_KEY = 'treasure_token';

export interface ScoreRecord {
  id: number;
  score: number;
  played_at: string;
}

export interface ScoreSummary {
  stats: { games: number; best: number | null; total: number };
  recent: ScoreRecord[];
}

export const getToken = () => localStorage.getItem(TOKEN_KEY);
const setToken = (token: string | null) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new Error('無法連線到伺服器，請確認已執行 npm run server');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `請求失敗（${res.status}）`, res.status);
  return data as T;
}

class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function authenticate(path: string, username: string, password: string) {
  const data = await request<{ token: string; username: string }>(path, {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setToken(data.token);
  return data.username;
}

export const signUp = (username: string, password: string) => authenticate('/api/signup', username, password);
export const signIn = (username: string, password: string) => authenticate('/api/signin', username, password);

export async function signOut() {
  try {
    await request('/api/signout', { method: 'POST' });
  } finally {
    setToken(null);
  }
}

/** Returns the logged-in username, or null if there is no valid session. */
export async function fetchMe(): Promise<string | null> {
  if (!getToken()) return null;
  try {
    return (await request<{ username: string }>('/api/me')).username;
  } catch (err) {
    // Only drop the token when the server rejects it; keep it if the server is just unreachable.
    if (err instanceof ApiError && err.status === 401) setToken(null);
    return null;
  }
}

export const saveScore = (score: number) =>
  request('/api/scores', { method: 'POST', body: JSON.stringify({ score }) });

export const fetchScores = () => request<ScoreSummary>('/api/scores');
