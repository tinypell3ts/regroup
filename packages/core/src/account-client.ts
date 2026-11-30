import { z } from "zod";
import { PBKDF2_ROUNDS, SessionInfo, SignedIn, credentials } from "./auth";
import { LinkPreview } from "./link";
import { Invite, Space, Spaces } from "./spaces";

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

  private async call(method: "GET" | "POST", path: string, { body, token }: { body?: unknown; token?: string }): Promise<unknown> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token !== undefined) headers["Authorization"] = `Bearer ${token}`;
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    let json: unknown;
    try {
      json = text === "" ? undefined : JSON.parse(text);
    } catch {
      json = undefined;
    }
    if (!response.ok) {
      throw new AccountError(response.status, Failure.safeParse(json).data?.error ?? `The server answered ${response.status}`);
    }
    return json;
  }
}
