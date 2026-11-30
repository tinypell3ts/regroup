# 0007. Require a shared sign-up key

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

The Worker is deployed at a public `workers.dev` address, and anyone who found it could sign up. On the free plan that can't cost money, but strangers could store data in D1 and the Durable Objects, and burn the 100,000 requests a day the app needs to sync. Accounts aren't checked by email either, so someone could take a friend's address before they sign up.

The app's owner wants friends and testers to be able to sign up with any email, each getting a space of their own, without joining anyone else's space. Joining a space stays separate: it needs an invite code a member of that space makes.

## Decision

- **Signing up needs the sign-up key**, one key shared with whoever is allowed to sign up. It's a Worker secret (`SIGNUP_KEY`), in the same form as invite codes (`ABCDE-FGHJK`, Crockford's base 32: 50 random bits), so it's easy to read out or type on a phone. It's compared in constant time after normalising the same way as invite codes. If the secret isn't set, signing up is closed.
- **It only lets someone make an account.** The account gets its own first space; it joins nobody's space. Invite codes stay the only way into a space.
- **Changing the secret** (`wrangler secret put SIGNUP_KEY`) stops the old key working for new sign-ups. Existing accounts aren't affected.
- The owner keeps the key in a password manager; development keeps its own in `apps/worker/.env`, and the tests use it.

## Alternatives considered

- **Open sign-up** — the problem above.
- **Invite-only sign-up, through a space's invite codes** — every new account would start in the inviter's space, which isn't wanted for testers.
- **An allowlist of emails** — proves nothing: anyone who knows an allowed email could sign up as that person first.
- **One key per person, each with a use limit** — tells people apart and can switch one off, but needs a way to make and manage keys. Left for when it's wanted.

## Consequences

- The sign-up screen has a sign-up key field.
- A shared key can be passed on; changing it is the remedy, and it can't tell who signed up with which key.
- The smoke and sync tests sign up their own users with the development key, so they no longer need the development token.
