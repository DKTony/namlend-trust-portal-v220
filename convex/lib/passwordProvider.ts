/**
 * Email and password provider that hashes in Node, not in a mutation.
 *
 * The library's own `Password` provider runs a JavaScript Scrypt inside the `auth:store`
 * mutation. In Convex's default runtime that takes about 15 seconds, and a mutation is
 * stopped after 1, so every password sign-in fails.
 *
 * So `authorize` (an action) has actions/passwordHash.ts check the password against the
 * stored hash, and hands the mutation that stored hash as proof of a match. The mutation only
 * compares the two, and still owns the failed-attempt limit, where database transactions stop
 * parallel guesses from slipping past it. Hash format and strength are unchanged: existing
 * passwords work.
 */
import { ConvexCredentials } from '@convex-dev/auth/providers/ConvexCredentials';
import { createAccount, retrieveAccount } from '@convex-dev/auth/server';
import type { GenericActionCtx } from 'convex/server';
import type { Value } from 'convex/values';
import { internal } from '../_generated/api';
import type { DataModel, Doc } from '../_generated/dataModel';

const PROVIDER = 'password';
/** 16-byte salt and 64-byte key in hex, as actions/passwordHash.ts writes them. */
const SCRYPT_HASH = /^[0-9a-f]{32}:[0-9a-f]{128}$/;
/** Sent when the password is wrong. Not hash-shaped, so it can never equal a stored hash. */
const NO_MATCH = 'no-match';

type Params = Record<string, Value | undefined>;
type Profile = Pick<Doc<'users'>, 'name' | 'phone'> & { email: string };

async function proofOfPassword(
  ctx: GenericActionCtx<DataModel>,
  password: string,
  storedHash: string | undefined
): Promise<string> {
  if (!storedHash || !SCRYPT_HASH.test(storedHash)) return NO_MATCH;
  const matches: boolean = await ctx.runAction(internal.actions.passwordHash.verify, {
    password,
    storedHash,
  });
  return matches ? storedHash : NO_MATCH;
}

async function findAccount(ctx: GenericActionCtx<DataModel>, email: string) {
  try {
    return (await retrieveAccount(ctx, { provider: PROVIDER, account: { id: email } })).account;
  } catch (error) {
    if (error instanceof Error && error.message === 'InvalidAccountId') return null;
    throw error;
  }
}

export function passwordProvider({ profile }: { profile: (params: Params) => Profile }) {
  return ConvexCredentials<DataModel>({
    id: PROVIDER,
    authorize: async (params, ctx) => {
      const { flow, password } = params;
      if (flow === 'reset' || flow === 'reset-verification') {
        throw new Error(`Password reset is not enabled for ${PROVIDER}`);
      }
      if (flow !== 'signIn' && flow !== 'signUp') throw new Error('Unsupported password flow');
      if (typeof password !== 'string') throw new Error('Missing `password` param');

      if (flow === 'signUp' && password.length < 8) throw new Error('Invalid password');
      const details = profile(params);
      const { email } = details;
      const existing = await findAccount(ctx, email);

      if (flow === 'signIn') {
        if (!existing) throw new Error('InvalidAccountId');
        const secret = await proofOfPassword(ctx, password, existing.secret);
        const { user } = await retrieveAccount(ctx, {
          provider: PROVIDER,
          account: { id: email, secret },
        });
        return { userId: user._id };
      }

      // For an email that already has an account the library treats sign-up as a sign-in
      // attempt, so it needs the same proof and counts towards the same limit.
      const secret: string = existing
        ? await proofOfPassword(ctx, password, existing.secret)
        : await ctx.runAction(internal.actions.passwordHash.hash, { password });
      const { user } = await createAccount(ctx, {
        provider: PROVIDER,
        account: { id: email, secret },
        profile: details,
      });
      return { userId: user._id };
    },
    // The library calls these inside its mutations, so they must stay cheap. Neither ever
    // sees a password: `secret` is always a hash or NO_MATCH, produced by `authorize`.
    crypto: {
      async hashSecret(secret) {
        // Without this, a caller passing a raw password (say, a future reset flow) would
        // have it stored in plain text.
        if (!SCRYPT_HASH.test(secret)) throw new Error('Expected a password hash');
        return secret;
      },
      async verifySecret(secret, storedHash) {
        return SCRYPT_HASH.test(storedHash) && secret === storedHash;
      },
    },
  });
}
