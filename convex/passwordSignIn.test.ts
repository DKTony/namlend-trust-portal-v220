/// <reference types="vite/client" />
/**
 * Password sign-in and sign-up, through the real `auth:signIn` action.
 *
 * Convex stops a mutation after 1 second of compute, and one Scrypt hash can take longer
 * than that. These tests pin two things: no hash ever runs inside a mutation, and moving
 * it out changed nothing a user or an attacker can observe.
 *
 * Run: npm run test:convex
 */
import { convexTest } from 'convex-test';
import { exportPKCS8, generateKeyPair } from 'jose';
import { Scrypt } from 'lucia';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, internal } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.*s');

const EMAIL = 'borrower@example.com';
const PASSWORD = 'Correct-horse-1';
const SCRYPT_HASH = /^[0-9a-f]{32}:[0-9a-f]{128}$/;

let privateKey = '';
beforeAll(async () => {
  const keys = await generateKeyPair('RS256', { extractable: true });
  privateKey = await exportPKCS8(keys.privateKey);
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubEnv('JWT_PRIVATE_KEY', privateKey);
  vi.stubEnv('CONVEX_SITE_URL', 'https://example.convex.site');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

type Backend = ReturnType<typeof setup>;
const setup = () => convexTest(schema, modules);

const signIn = (t: Backend, password: string, email = EMAIL) =>
  t.action(api.auth.signIn, {
    provider: 'password',
    params: { email, password, flow: 'signIn' },
  });

const signUp = (t: Backend, password: string, extra: Record<string, string> = {}) =>
  t.action(api.auth.signIn, {
    provider: 'password',
    params: { email: EMAIL, password, flow: 'signUp', ...extra },
  });

const accounts = (t: Backend) => t.run((ctx) => ctx.db.query('authAccounts').collect());

/** An account stored the way every existing one is: a Scrypt hash written by the library. */
async function withExistingAccount(password = PASSWORD) {
  const t = setup();
  const secret = await new Scrypt().hash(password);
  await t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', { email: EMAIL });
    await ctx.db.insert('authAccounts', {
      userId,
      provider: 'password',
      providerAccountId: EMAIL,
      secret,
    });
  });
  return { t, secret };
}

/** Records where each Scrypt call came from, while still doing the real work. */
function recordHashCallers() {
  const callers: string[] = [];
  const { hash, verify } = Scrypt.prototype;
  vi.spyOn(Scrypt.prototype, 'hash').mockImplementation(function (this: Scrypt, ...args) {
    callers.push(new Error().stack ?? '');
    return hash.apply(this, args);
  });
  vi.spyOn(Scrypt.prototype, 'verify').mockImplementation(function (this: Scrypt, ...args) {
    callers.push(new Error().stack ?? '');
    return verify.apply(this, args);
  });
  return callers;
}
/** The library's mutation handlers all live in its `mutations/` folder. */
const insideMutation = (stack: string) => /implementation\/mutations\//.test(stack);

describe('no password hash runs inside a mutation', () => {
  test('signing in', async () => {
    const { t } = await withExistingAccount();
    const callers = recordHashCallers();
    await signIn(t, PASSWORD);
    expect(callers).toHaveLength(1);
    expect(callers.filter(insideMutation)).toEqual([]);
  });

  test('signing up', async () => {
    const t = setup();
    const callers = recordHashCallers();
    await signUp(t, PASSWORD);
    expect(callers).toHaveLength(1);
    expect(callers.filter(insideMutation)).toEqual([]);
  });

  test('signing up with an email that already has an account', async () => {
    const { t } = await withExistingAccount();
    const callers = recordHashCallers();
    await expect(signUp(t, 'Wrong-password-1')).rejects.toThrow('already exists');
    expect(callers).toHaveLength(1);
    expect(callers.filter(insideMutation)).toEqual([]);
  });
});

describe('sign-in', () => {
  test('accepts the right password for an account stored before this change', async () => {
    const { t, secret } = await withExistingAccount();
    const result = await signIn(t, PASSWORD);
    expect(result.tokens?.token).toEqual(expect.any(String));
    expect((await accounts(t))[0].secret).toBe(secret);
  });

  test('rejects a wrong password', async () => {
    const { t } = await withExistingAccount();
    await expect(signIn(t, 'Wrong-password-1')).rejects.toThrow('InvalidSecret');
  });

  test('rejects an email with no account', async () => {
    await expect(signIn(setup(), PASSWORD)).rejects.toThrow('InvalidAccountId');
  });

  test('rejects the stored hash used as a password', async () => {
    const { t, secret } = await withExistingAccount();
    await expect(signIn(t, secret)).rejects.toThrow('InvalidSecret');
  });

  test('rejects every password when the account has no stored hash', async () => {
    const { t } = await withExistingAccount();
    await t.run(async (ctx) => {
      const [account] = await ctx.db.query('authAccounts').collect();
      await ctx.db.patch(account._id, { secret: undefined });
    });
    await expect(signIn(t, PASSWORD)).rejects.toThrow('InvalidSecret');
    await expect(signIn(t, '')).rejects.toThrow('InvalidSecret');
  });

  test('refuses even the right password after ten wrong ones', async () => {
    const { t } = await withExistingAccount();
    for (let i = 0; i < 10; i++) {
      await expect(signIn(t, 'Wrong-password-1')).rejects.toThrow('InvalidSecret');
    }
    await expect(signIn(t, PASSWORD)).rejects.toThrow('TooManyFailedAttempts');
  }, 30_000);

  test('a successful sign-in clears earlier wrong attempts', async () => {
    const { t } = await withExistingAccount();
    await expect(signIn(t, 'Wrong-password-1')).rejects.toThrow('InvalidSecret');
    await signIn(t, PASSWORD);
    expect(await t.run((ctx) => ctx.db.query('authRateLimits').collect())).toEqual([]);
  });
});

describe('sign-up', () => {
  test('stores a Scrypt hash, never the password, and that password then signs in', async () => {
    const t = setup();
    await signUp(t, PASSWORD);
    const [account] = await accounts(t);
    expect(account.secret).toMatch(SCRYPT_HASH);
    expect(account.secret).not.toContain(PASSWORD);
    expect((await signIn(t, PASSWORD)).tokens?.token).toEqual(expect.any(String));
  });

  test('saves the name, phone and ID number and normalises the email', async () => {
    const t = setup();
    await signUp(t, PASSWORD, {
      email: ' Borrower@Example.com ',
      name: 'Test Borrower',
      phone: '+264811230000',
      idNumber: '90010100999',
    });
    const [profile] = await t.run((ctx) => ctx.db.query('profiles').collect());
    expect(profile).toMatchObject({
      email: EMAIL,
      fullName: 'Test Borrower',
      phone: '+264811230000',
      idNumber: '90010100999',
    });
    expect((await accounts(t))[0].providerAccountId).toBe(EMAIL);
  });

  test('rejects a password under eight characters without creating an account', async () => {
    const t = setup();
    await expect(signUp(t, 'short')).rejects.toThrow('Invalid password');
    expect(await accounts(t)).toEqual([]);
  });

  test('with an existing email and its right password, signs in to that account', async () => {
    const { t } = await withExistingAccount();
    expect((await signUp(t, PASSWORD)).tokens?.token).toEqual(expect.any(String));
    expect(await accounts(t)).toHaveLength(1);
  });

  test('wrong passwords for an existing email count towards the sign-in limit', async () => {
    const { t } = await withExistingAccount();
    for (let i = 0; i < 10; i++) {
      await expect(signUp(t, 'Wrong-password-1')).rejects.toThrow('already exists');
    }
    await expect(signUp(t, PASSWORD)).rejects.toThrow('too many failed attempts');
    await expect(signIn(t, PASSWORD)).rejects.toThrow('TooManyFailedAttempts');
  }, 30_000);
});

// The library hashes whatever a caller hands it. Ours expects a finished hash, so code that
// passes a raw password (a future reset flow, say) must fail instead of storing it.
test('refuses to store a password that has not been hashed', async () => {
  const { t, secret } = await withExistingAccount();
  await expect(
    t.mutation(internal.auth.store, {
      args: {
        type: 'modifyAccount',
        provider: 'password',
        account: { id: EMAIL, secret: 'New-password-1' },
      },
    })
  ).rejects.toThrow('Expected a password hash');
  expect((await accounts(t))[0].secret).toBe(secret);
});

test('password reset is still reported as not enabled', async () => {
  const { t } = await withExistingAccount();
  await expect(
    t.action(api.auth.signIn, { provider: 'password', params: { email: EMAIL, flow: 'reset' } })
  ).rejects.toThrow('Password reset is not enabled');
});
