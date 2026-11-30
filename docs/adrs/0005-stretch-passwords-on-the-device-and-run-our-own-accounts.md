# 0005. Stretch passwords on the device, and run our own accounts

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Accounts use an email and a password. A stored password must be hashed with a deliberately slow function (scrypt, Argon2, or PBKDF2 with hundreds of thousands of rounds), so a leaked database can't be cracked quickly. That takes tens to hundreds of milliseconds of CPU.

The Worker runs on Cloudflare's free plan, which allows **10ms of CPU per request** and fails the request with Error 1102 when it's exceeded (waiting on D1 doesn't count). People running Better Auth, the library the design named, on the free plan report sign-up and sign-in failing for exactly this reason. Paying for Workers Paid ($5 a month) lifts the limit but breaks the rule that the app costs nothing to run, and weakening the hash to fit 10ms throws away its point.

Once the slow hashing moves off the Worker, what's left for an auth library is small: users, sessions as bearer tokens, and checks on requests. The app uses no cookies, no social sign-in and no email flows yet.

## Decision

- **The device stretches the password** before sending it: PBKDF2 with SHA-256, 600,000 rounds (OWASP's current figure), salted with `regroup:` and the account's email (trimmed and lowercased), giving a 32-byte key. The password itself never leaves the device. The code is in `packages/core`, using Web Crypto, which devices and Bun both have.
- **The Worker stores a quick keyed hash of that key**: HMAC-SHA256 under a server secret (`AUTH_PEPPER`, a Wrangler secret), compared in constant time. That costs microseconds. Someone with the database but not the secret can't test a guess at all; someone with both still has to stretch every guess 600,000 times.
- **Sessions are our own:** a random 32-byte token, given to the device once and stored in D1 only as its SHA-256 hash. A session lasts 90 days, renewed (at most once a day) whenever it's used. Signing out deletes it.
- **Guessing is limited:** after 10 wrong passwords for one email within 15 minutes, sign-in for that email is refused until the window ends.
- **No auth library.** The rules (normalising emails, stretching, token hashing, when a session renews, when sign-in is locked) are pure functions in `packages/core` with tests; the Worker does the D1 reads and writes.

## Alternatives considered

- **Better Auth hashing on the Worker** — over the free plan's CPU limit.
- **Better Auth with device-side stretching and a quick custom hash** — keeps its plugins (Google sign-in, passkeys) for later, but it's a large dependency doing little for now, and its own CPU use per request on the free plan is unproven.
- **Workers Paid** — $5 a month.
- **A weaker hash on the Worker** (a few thousand PBKDF2 rounds) — fits in 10ms, but a leaked database would be cheap to crack.
- **Codes by email instead of passwords** — considered for this phase and left for later: it needs a way to send email to anyone.

## Consequences

- Signing up or in takes a moment on the device (about half a second on a phone) while it stretches the password.
- Changing an account's email changes the salt, so it needs the password again (changing email isn't built yet).
- Google sign-in or passkeys, when wanted, are ours to write rather than a plugin.
- `AUTH_PEPPER` has to be kept: losing it locks everyone out, and changing it means everyone sets their password again.
- The server never sees a password, so it can't check one against lists of leaked passwords; the device enforces a minimum length.
