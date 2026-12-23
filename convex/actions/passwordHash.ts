'use node';
/**
 * Password hashing for lib/passwordProvider.ts, in the Node runtime.
 *
 * Node's built-in scrypt takes well under a second. The same hash in JavaScript takes about
 * 15 seconds in Convex's default runtime, where the rest of sign-in runs.
 *
 * Output is identical to `Scrypt` from lucia, which wrote every existing password hash:
 * `<salt>:<key>` in hex, with the salt used as text and the password normalised to NFKC.
 * Changing any of the numbers below would lock existing users out.
 */
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { v } from 'convex/values';
import { internalAction } from '../_generated/server';

const KEY_BYTES = 64;
// Scrypt needs 128 * N * r bytes (32 MiB here), which is Node's limit rather than under it.
const COST: ScryptOptions = { N: 16384, r: 16, p: 1, maxmem: 64 * 1024 * 1024 };

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, KEY_BYTES, COST, (error, key) =>
      error ? reject(error) : resolve(key)
    );
  });
}

export const hash = internalAction({
  args: { password: v.string() },
  returns: v.string(),
  handler: async (_ctx, { password }): Promise<string> => {
    const salt = randomBytes(16).toString('hex');
    return `${salt}:${(await deriveKey(password, salt)).toString('hex')}`;
  },
});

export const verify = internalAction({
  args: { password: v.string(), storedHash: v.string() },
  returns: v.boolean(),
  handler: async (_ctx, { password, storedHash }): Promise<boolean> => {
    const [salt, key] = storedHash.split(':');
    const expected = Buffer.from(key ?? '', 'hex');
    if (!salt || expected.length !== KEY_BYTES) return false;
    return timingSafeEqual(await deriveKey(password, salt), expected);
  },
});
