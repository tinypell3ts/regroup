// A throwaway account for the smoke and sync tests, signed up with the
// sign-up key, so they run in a space of their own and never touch
// anyone else's. SYNC_URL picks the Worker (wrangler dev by default),
// and SIGNUP_KEY must be the one that Worker has.
import { AccountClient } from "@regroup/core";

export const SYNC_BASE = process.env.SYNC_URL ?? "ws://127.0.0.1:8787";
export const HTTP_BASE = SYNC_BASE.replace(/^ws/, "http");

const signupKey = process.env.SIGNUP_KEY ?? "";
if (!signupKey) throw new Error("SIGNUP_KEY isn't set: copy .env.example to .env and fill it in");

// The server never sees the password, so tests can stretch it far less.
export const accounts = new AccountClient(HTTP_BASE, undefined, 1000);

export type TestAccount = { email: string; password: string; token: string; userId: string; spaceId: string };

/** A new account with a test email and password, and the id of its first space. */
export async function testAccount(spaceName = "Test space"): Promise<TestAccount> {
  const email = `test-${Bun.randomUUIDv7()}@example.com`;
  const password = crypto.randomUUID();
  const signed = await accounts.signUp(email, password, signupKey, spaceName);
  const [space] = await accounts.spaces(signed.token);
  if (!space) throw new Error("signing up made no space");
  return { email, password, token: signed.token, userId: signed.user.id, spaceId: space.id };
}
