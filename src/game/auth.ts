import { SavedProgress } from './types';

export interface AuthConfig {
  configured: boolean;
  clientId: string | null;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture: string | null;
}

export interface AuthSessionPayload {
  token: string;
  user: AuthUser;
  progress: SavedProgress | null;
}

export function isSafeGoogleAvatarUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    if (host === 'googleusercontent.com' || host.endsWith('.googleusercontent.com')) {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchAuthConfig(): Promise<AuthConfig> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch('/api/auth/config', { cache: 'no-store' });
      if (!res.ok) {
        if (attempt === 0) continue;
        return { configured: false, clientId: null };
      }
      const data = (await res.json()) as Partial<AuthConfig>;
      const clientId =
        typeof data.clientId === 'string' && data.clientId.trim() ? data.clientId.trim() : null;
      return {
        configured: Boolean(data.configured && clientId),
        clientId,
      };
    } catch {
      if (attempt === 1) return { configured: false, clientId: null };
    }
  }
  return { configured: false, clientId: null };
}

export async function loginWithGoogleCredential(credential: string): Promise<AuthSessionPayload> {
  const res = await fetch('/api/auth/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AuthSessionPayload> & {
    error?: string;
  };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Gagal masuk dengan Google.');
  }
  return {
    token: data.token,
    user: {
      ...data.user,
      picture: isSafeGoogleAvatarUrl(data.user.picture),
    },
    progress: data.progress ?? null,
  };
}

export type CloudSessionResult =
  | { status: 'ok'; user: AuthUser; progress: SavedProgress | null }
  | { status: 'unauthorized' }
  | { status: 'error' };

export async function fetchCloudSessionStatus(token: string): Promise<CloudSessionResult> {
  try {
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (res.status === 401 || res.status === 403) {
      return { status: 'unauthorized' };
    }
    if (!res.ok) return { status: 'error' };
    const data = (await res.json()) as { user?: AuthUser; progress?: SavedProgress | null };
    if (!data.user) return { status: 'unauthorized' };
    return {
      status: 'ok',
      user: {
        ...data.user,
        picture: isSafeGoogleAvatarUrl(data.user.picture),
      },
      progress: data.progress ?? null,
    };
  } catch {
    return { status: 'error' };
  }
}

export async function fetchCloudSession(token: string): Promise<{
  user: AuthUser;
  progress: SavedProgress | null;
} | null> {
  const result = await fetchCloudSessionStatus(token);
  if (result.status !== 'ok') return null;
  return { user: result.user, progress: result.progress };
}

export async function saveCloudProfile(
  token: string,
  progress: SavedProgress
): Promise<SavedProgress | null> {
  try {
    const res = await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ progress }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { progress?: SavedProgress | null };
    return data.progress ?? null;
  } catch {
    return null;
  }
}

export async function logoutCloudSession(token: string): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // ignore network error on sign-out
  }
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize(config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }): void;
          renderButton(
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              width?: number;
              locale?: string;
            }
          ): void;
          disableAutoSelect(): void;
        };
      };
    };
  }
}

let gisScriptPromise: Promise<boolean> | null = null;
let gisInitializedClientId: string | null = null;
let gisActiveCallback: ((credential: string) => void) | null = null;

export function setGoogleCredentialHandler(handler: (credential: string) => void) {
  gisActiveCallback = handler;
}

export function ensureGoogleIdentityInitialized(clientId: string): boolean {
  const gsi = window.google?.accounts?.id;
  if (!gsi) return false;
  if (gisInitializedClientId === clientId) return true;
  gsi.initialize({
    client_id: clientId,
    callback: (res) => {
      if (res.credential && gisActiveCallback) {
        gisActiveCallback(res.credential);
      }
    },
    auto_select: false,
    cancel_on_tap_outside: true,
  });
  gisInitializedClientId = clientId;
  return true;
}

export function loadGoogleIdentityScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.google?.accounts?.id) return Promise.resolve(true);
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (!ok) {
        gisScriptPromise = null;
      }
      resolve(ok);
    };

    const timer = window.setTimeout(() => {
      finish(Boolean(window.google?.accounts?.id));
    }, 8000);

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      if (existing.dataset.gisState === 'loaded') {
        finish(Boolean(window.google?.accounts?.id));
        return;
      }
      if (existing.dataset.gisState === 'error') {
        existing.remove();
      } else {
        existing.addEventListener(
          'load',
          () => {
            existing.dataset.gisState = 'loaded';
            finish(Boolean(window.google?.accounts?.id));
          },
          { once: true }
        );
        existing.addEventListener(
          'error',
          () => {
            existing.dataset.gisState = 'error';
            existing.remove();
            finish(false);
          },
          { once: true }
        );
        return;
      }
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.gisState = 'loaded';
      finish(Boolean(window.google?.accounts?.id));
    };
    script.onerror = () => {
      script.dataset.gisState = 'error';
      script.remove();
      finish(false);
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}
