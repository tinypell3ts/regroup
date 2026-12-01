import { AccountClient, DeviceStore, sharesTasks, type Invite, type LinkPreview, type Member, type Space, type User } from "@regroup/core";
import { useEffect, useState } from "react";
import { HTTP_BASE } from "./server";
import { keychain } from "./session-token";
import { currentSpaceId, currentUserId } from "./store";
import { deleteAllDatabases, tauriSql } from "./sql";
import { deleteAllFiles } from "./files";
import { stopSync } from "./sync";

// Who is signed in on this device. Signing in happens once, online; after
// that the app opens from what the device keeps (the account and its
// spaces in the device database, the token in the keychain), with no
// connection needed.

export const accounts = new AccountClient(HTTP_BASE);

// The device has a password check of its own, since the server never sees the password.
export const MIN_PASSWORD_LENGTH = 8;

let device: Promise<DeviceStore> | undefined;

function openDevice(): Promise<DeviceStore> {
  device ??= DeviceStore.open(tauriSql("device"));
  return device;
}

export type Session = { user: User; token: string; space: Space; spaces: Space[] };

/** The session saved on this device, read without the network: undefined if nobody is signed in. */
export async function savedSession(): Promise<Session | undefined> {
  const store = await openDevice();
  const [user, token, space, spaces] = await Promise.all([store.account(), keychain.get(), store.currentSpace(), store.spaces()]);
  if (!user || !token || !space) return undefined;
  return { user, token, space, spaces };
}

/**
 * Signs up or in, keeps the token in the keychain and the account and its
 * spaces on the device, then starts the app again from them. Someone else
 * signing in on this device starts with none of the last account's data.
 */
export async function signIn(how: "sign-in" | "sign-up", email: string, password: string, signupKey = "", spaceName?: string): Promise<void> {
  const signed = how === "sign-up" ? await accounts.signUp(email, password, signupKey, spaceName) : await accounts.signIn(email, password);
  await keychain.save(signed.token);
  const spaces = await accounts.spaces(signed.token);
  const before = await (await openDevice()).account();
  if (before && before.id !== signed.user.id) {
    await deleteAllDatabases();
    await deleteAllFiles();
    device = undefined;
  }
  await (await openDevice()).signedIn(signed.user, spaces);
  location.reload();
}

/**
 * Online, checks the saved session is still live (which renews it) and
 * brings the list of spaces up to date. "ended" means sign in again; the
 * device's data stays. "unknown" means the server couldn't be reached.
 */
export async function checkSession(session: Session): Promise<"live" | "ended" | "unknown"> {
  try {
    if ((await accounts.session(session.token)) === undefined) {
      await keychain.forget();
      return "ended";
    }
    await (await openDevice()).setSpaces(await accounts.spaces(session.token));
    return "live";
  } catch {
    return "unknown";
  }
}


/**
 * Signs out: ends the session on the server if it can be reached (if not,
 * it expires by itself), forgets the token, and deletes every database on
 * the device, then starts the app again at the sign-in screen.
 */
export async function signOut(): Promise<void> {
  stopSync();
  const token = await keychain.get();
  if (token) await accounts.signOut(token).catch(() => undefined);
  await keychain.forget();
  await deleteAllDatabases();
  await deleteAllFiles();
  device = undefined;
  location.reload();
}

/** Shows another of your spaces: remembered on this device, and the app starts again in it. */
export async function switchSpace(spaceId: string): Promise<void> {
  await (await openDevice()).chooseSpace(spaceId);
  location.reload();
}

/** A new invite code to the space on screen. */
export async function inviteToSpace(spaceId: string): Promise<Invite> {
  return accounts.invite(await signedInToken(), spaceId);
}

/** Joins the space an invite code is for, and starts the app again in it. */
export async function joinSpace(code: string): Promise<void> {
  const token = await signedInToken();
  const space = await accounts.redeem(token, code);
  const store = await openDevice();
  await store.setSpaces(await accounts.spaces(token));
  await store.chooseSpace(space.id);
  location.reload();
}

/** A link's title and picture, which the Worker reads for a member of the space. */
export async function previewLink(spaceId: string, url: string): Promise<LinkPreview> {
  return accounts.linkPreview(await signedInToken(), spaceId, url);
}

const membersHeard = new Set<() => void>();

/** Asks for a space's members again (after changing your name or photo, say), and tells whoever shows them. */
export async function refreshMembers(spaceId: string | undefined): Promise<void> {
  if (!spaceId) return;
  const fresh = await accounts.members(await signedInToken(), spaceId);
  await (await openDevice()).setMembers(spaceId, fresh);
  membersHeard.forEach((heard) => heard());
  if (known?.spaceId === spaceId) await readKnown(spaceId);
}

// The shown space's members as this device last heard, read once and
// shared by everything that shows who's doing a task, so a list of rows
// doesn't each read them or ask the server.
let known: { spaceId: string; members: readonly Member[] } | undefined;
const knownHeard = new Set<() => void>();

async function readKnown(spaceId: string): Promise<void> {
  known = { spaceId, members: await (await openDevice()).members(spaceId) };
  knownHeard.forEach((heard) => heard());
}

/**
 * Who's in the shown space, who you are, and whether it's shared: only
 * then does anything say who's doing a task.
 */
export function usePeopleHere(): { members: readonly Member[]; meId: string | undefined; shared: boolean } {
  const spaceId = currentSpaceId();
  const [, heard] = useState(0);
  useEffect(() => {
    const rerender = () => heard((n) => n + 1);
    knownHeard.add(rerender);
    if (spaceId && known?.spaceId !== spaceId) void readKnown(spaceId);
    return () => {
      knownHeard.delete(rerender);
    };
  }, [spaceId]);
  const members = known !== undefined && known.spaceId === spaceId ? known.members : [];
  return { members, meId: currentUserId(), shared: sharesTasks(members) };
}

/**
 * Who's in a space, with their names and photos: as this device last
 * heard, then fetched fresh, so a comment can say who wrote it, offline
 * too.
 */
export function useMembers(spaceId: string | undefined): readonly Member[] {
  const [members, setMembers] = useState<readonly Member[]>([]);
  useEffect(() => {
    if (!spaceId) return;
    let live = true;
    const read = async () => {
      const kept = await (await openDevice()).members(spaceId);
      if (live) setMembers(kept);
    };
    membersHeard.add(read);
    void read().then(() =>
      refreshMembers(spaceId).catch(() => {
        // Offline: the ones last heard will do.
      }),
    );
    return () => {
      live = false;
      membersHeard.delete(read);
    };
  }, [spaceId]);
  return members;
}

/** The signed-in person, as the space's members list has them. */
export function useMe(): Member | undefined {
  const members = useMembers(currentSpaceId());
  const me = currentUserId();
  return members.find((member) => member.id === me);
}

export async function signedInToken(): Promise<string> {
  const token = await keychain.get();
  if (!token) throw new Error("not signed in");
  return token;
}
