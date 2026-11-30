import { z } from "zod";
import { PBKDF2_ROUNDS, SessionInfo, SignedIn, credentials } from "./auth";
import { LinkPreview } from "./link";
import type { Profile } from "./people";
import { Invite, Members, Space, Spaces, type Member } from "./spaces";

// The device's side of the Worker's account endpoints, and of reading a
// link for a note. Every answer is checked with Zod. The password is stretched here, so it never leaves
// the device.

/** A refusal from the server, with its status and the message to show. */
export class AccountError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "AccountError";
  }
}

const Failure = z.object({ error: z.string() });

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export class AccountClient {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: Fetch = (url, init) => fetch(url, init),
    private readonly rounds = PBKDF2_ROUNDS,
  ) {}

  async signUp(email: string, password: string, signupKey: string, spaceName?: string): Promise<SignedIn> {
    const body = { ...(await credentials(email, password, this.rounds)), signupKey, ...(spaceName ? { spaceName } : {}) };
    return SignedIn.parse(await this.call("POST", "/auth/sign-up", { body }));
  }

  async signIn(email: string, password: string): Promise<SignedIn> {
    return SignedIn.parse(await this.call("POST", "/auth/sign-in", { body: await credentials(email, password, this.rounds) }));
  }

  /** Ends the session on the server. */
  async signOut(token: string): Promise<void> {
    await this.call("POST", "/auth/sign-out", { token });
  }

  /** Whose session it is, renewing it if due; undefined if it has ended or expired. */
  async session(token: string): Promise<SessionInfo | undefined> {
    try {
      return SessionInfo.parse(await this.call("GET", "/auth/session", { token }));
    } catch (error) {
      if (error instanceof AccountError && error.status === 401) return undefined;
      throw error;
    }
  }

  async spaces(token: string): Promise<Space[]> {
    return Spaces.parse(await this.call("GET", "/spaces", { token })).spaces;
  }

  /** Who's in a space you're in, so their comments can say who wrote them. */
  async members(token: string, spaceId: string): Promise<Member[]> {
    return Members.parse(await this.call("GET", `/spaces/${encodeURIComponent(spaceId)}/members`, { token })).members;
  }

  /** A new invite code to a space you're in. */
  async invite(token: string, spaceId: string): Promise<Invite> {
    return Invite.parse(await this.call("POST", `/spaces/${encodeURIComponent(spaceId)}/invites`, { token }));
  }

  /** Joins the space an invite code is for. */
  async redeem(token: string, code: string): Promise<Space> {
    return Space.parse(await this.call("POST", "/invites/redeem", { token, body: { code } }));
  }

  /** A link's title and picture, read by the Worker for a member of the space. */
  async linkPreview(token: string, spaceId: string, url: string): Promise<LinkPreview> {
    return LinkPreview.parse(await this.call("POST", `/spaces/${encodeURIComponent(spaceId)}/link-preview`, { token, body: { url } }));
  }

  /** Sends a file to its space, under the hash of its content. */
  async uploadFile(token: string, spaceId: string, hash: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    await this.putBytes(token, this.filePath(spaceId, hash), bytes);
  }

  /** A file from its space, by its hash, or undefined if it isn't there (or not yet). */
  async downloadFile(token: string, spaceId: string, hash: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
    return this.getBytes(token, this.filePath(spaceId, hash));
  }

  /** Sets your name, or clears it with null. */
  async setName(token: string, name: string | null): Promise<void> {
    const profile: Profile = { name };
    await this.call("PUT", "/me/profile", { token, body: profile });
  }

  /** Makes this small square photo yours, sent under the hash of its content. */
  async setPhoto(token: string, hash: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    await this.putBytes(token, `/me/photo/${encodeURIComponent(hash)}`, bytes);
  }

  /** Takes your photo away, back to your initials. */
  async removePhoto(token: string): Promise<void> {
    await this.call("DELETE", "/me/photo", { token });
  }

  /** Someone's photo, by its hash, or undefined if it's no longer theirs. */
  async personPhoto(token: string, userId: string, hash: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
    return this.getBytes(token, `/people/${encodeURIComponent(userId)}/photo/${encodeURIComponent(hash)}`);
  }

  private filePath(spaceId: string, hash: string): string {
    return `/spaces/${encodeURIComponent(spaceId)}/files/${encodeURIComponent(hash)}`;
  }

  private async putBytes(token: string, path: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" },
      body: bytes,
    });
    if (!response.ok) throw await failureOf(response);
  }

  // Undefined for something that isn't there (or not yet).
  private async getBytes(token: string, path: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, { method: "GET", headers: { Authorization: `Bearer ${token}` } });
    if (response.status === 404) return undefined;
    if (!response.ok) throw await failureOf(response);
    return new Uint8Array(await response.arrayBuffer());
  }

  private async call(method: "GET" | "POST" | "PUT" | "DELETE", path: string, { body, token }: { body?: unknown; token?: string }): Promise<unknown> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token !== undefined) headers["Authorization"] = `Bearer ${token}`;
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw await failureOf(response);
    return jsonOf(await response.text());
  }
}

function jsonOf(text: string): unknown {
  try {
    return text === "" ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

// A refusal, with the server's own words when it gave them.
async function failureOf(response: Response): Promise<AccountError> {
  const said = Failure.safeParse(jsonOf(await response.text())).data?.error;
  return new AccountError(response.status, said ?? `The server answered ${response.status}`);
}
