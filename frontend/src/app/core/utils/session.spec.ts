import {
  clearStoredUser,
  purgeLegacySession,
  readStoredUser,
  writeStoredUser,
} from './session';

const validUser = { name: 'Ana Souza', email: 'ana@example.com', role: 'ADMIN' as const };

describe('session storage helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('round-trips a valid profile', () => {
    writeStoredUser(validUser);
    expect(readStoredUser()).toEqual(validUser);

    clearStoredUser();
    expect(readStoredUser()).toBeNull();
  });

  it('rejects corrupted or incomplete profiles', () => {
    localStorage.setItem('vnm.user', '{not-json');
    expect(readStoredUser()).toBeNull();

    localStorage.setItem('vnm.user', JSON.stringify({ name: 'Ana', email: 'ana@example.com' }));
    expect(readStoredUser()).toBeNull();

    localStorage.setItem(
      'vnm.user',
      JSON.stringify({ name: 'Ana', email: 'ana@example.com', role: 'SUPERUSER' }),
    );
    expect(readStoredUser()).toBeNull();
  });

  it('removes the legacy token-bearing session key', () => {
    localStorage.setItem('vnm.session', 'legacy-token');
    purgeLegacySession();
    expect(localStorage.getItem('vnm.session')).toBeNull();
  });

  it('ignores storage failures (private mode / quota)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage unavailable');
    });

    expect(() => writeStoredUser(validUser)).not.toThrow();
    expect(() => clearStoredUser()).not.toThrow();
    expect(() => purgeLegacySession()).not.toThrow();
    expect(readStoredUser()).toBeNull();
  });
});
