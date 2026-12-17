import { AuthUser } from '../models/auth.models';

const USER_STORAGE_KEY = 'vnm.user';
const LEGACY_SESSION_KEY = 'vnm.session';

/**
 * Only non-sensitive profile data (name, email, role) is persisted in
 * localStorage so the UI can render immediately after a reload.
 *
 * The access token lives exclusively in memory (see AuthStore) and the
 * refresh token lives in an HttpOnly cookie that JavaScript cannot read,
 * which removes token theft via XSS from the threat model.
 */
export function readStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (
      typeof parsed.name !== 'string' ||
      typeof parsed.email !== 'string' ||
      (parsed.role !== 'ADMIN' && parsed.role !== 'CUSTOMER')
    ) {
      return null;
    }
    return { name: parsed.name, email: parsed.email, role: parsed.role };
  } catch {
    return null;
  }
}

export function writeStoredUser(user: AuthUser): void {
  try {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Storage may be unavailable (private mode); the in-memory session still works.
  }
}

export function clearStoredUser(): void {
  try {
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Removes the token-bearing session object persisted by previous versions.
 */
export function purgeLegacySession(): void {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    // Ignore storage errors.
  }
}

purgeLegacySession();
