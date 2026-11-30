import { describe, expect, test } from "bun:test";
import { AccountClient, AccountError, type Fetch } from "./account-client";
import { stretchPassword } from "./auth";
import { toBase64 } from "./bytes";

type Sent = { url: string; method: string | undefined; headers: Record<string, string>; body: unknown };

// A server that answers every request with `status` and `body`, and
// remembers what it was sent.
function server(status: number, body?: unknown): { fetch: Fetch; sent: Sent[] } {
  const sent: Sent[] = [];
  return {
    sent,
    fetch: async (url, init) => {
      sent.push({
        url,
        method: init.method,
        headers: (init.headers ?? {}) as Record<string, string>,
        body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
      });
      return new Response(body === undefined ? null : JSON.stringify(body), { status });
    },
  };
}

const token = "a".repeat(64);
const user = { id: "0193f6c2-0000-7000-8000-000000000001", email: "sam@example.com" };
const ROUNDS = 10;

describe("AccountClient", () => {
  test("signs up with the stretched password, never the password itself", async () => {
    const { fetch, sent } = server(201, { token, user });
    const signed = await new AccountClient("http://w", fetch, ROUNDS).signUp(" Sam@Example.com", "correct horse", "ABCDE-FGHJK", "Us");
    expect(signed).toEqual({ token, user });
    expect(sent[0]?.url).toBe("http://w/auth/sign-up");
    expect(sent[0]?.method).toBe("POST");
    const key = toBase64(await stretchPassword("correct horse", "sam@example.com", ROUNDS));
    expect(sent[0]?.body).toEqual({ email: "sam@example.com", key, signupKey: "ABCDE-FGHJK", spaceName: "Us" });
    expect(JSON.stringify(sent[0])).not.toContain("correct horse");
  });

  test("leaves the space's name out when there isn't one", async () => {
    const { fetch, sent } = server(201, { token, user });
    await new AccountClient("http://w", fetch, ROUNDS).signUp("sam@example.com", "correct horse", "ABCDE-FGHJK");
    expect(Object.keys(sent[0]?.body as object)).toEqual(["email", "key", "signupKey"]);
  });

  test("signs in", async () => {
    const { fetch, sent } = server(200, { token, user });
    expect(await new AccountClient("http://w", fetch, ROUNDS).signIn("sam@example.com", "correct horse")).toEqual({ token, user });
    expect(sent[0]?.url).toBe("http://w/auth/sign-in");
  });

  test("sends the token as a bearer token", async () => {
    const { fetch, sent } = server(200, { spaces: [{ id: "s", name: "Us" }] });
    expect(await new AccountClient("http://w", fetch).spaces(token)).toEqual([{ id: "s", name: "Us" }]);
    expect(sent[0]?.headers["Authorization"]).toBe(`Bearer ${token}`);
    expect(sent[0]?.method).toBe("GET");
  });

  test.each([
    ["a live session", 200, { user, expiresAt: 5 }, { user, expiresAt: 5 }],
    ["an ended or expired one", 401, { error: "Not signed in" }, undefined],
  ])("session() with %s", async (_, status, body, expected) => {
    expect(await new AccountClient("http://w", server(status, body).fetch).session(token)).toEqual(expected);
  });

  test("lists who's in a space", async () => {
    const members = [{ id: "user-1", email: "sam@example.com" }];
    const { fetch, sent } = server(200, { members });
    expect(await new AccountClient("http://w", fetch).members(token, "space-1")).toEqual(members);
    expect(sent[0]?.url).toBe("http://w/spaces/space-1/members");
    expect(sent[0]?.headers["Authorization"]).toBe(`Bearer ${token}`);
  });

  test("makes an invite code for a space", async () => {
    const { fetch, sent } = server(201, { code: "ABCDE-FGHJK", expiresAt: 9 });
    expect(await new AccountClient("http://w", fetch).invite(token, "space-1")).toEqual({ code: "ABCDE-FGHJK", expiresAt: 9 });
    expect(sent[0]?.url).toBe("http://w/spaces/space-1/invites");
    expect(sent[0]?.method).toBe("POST");
    expect(sent[0]?.headers["Authorization"]).toBe(`Bearer ${token}`);
  });

  test("asks for a link's title and picture", async () => {
    const preview = { title: "The Old Barn", image: "https://cdn.example.com/barn.jpg" };
    const { fetch, sent } = server(200, preview);
    expect(await new AccountClient("http://w", fetch).linkPreview(token, "space-1", "https://example.com/barn")).toEqual(preview);
    expect(sent[0]?.url).toBe("http://w/spaces/space-1/link-preview");
    expect(sent[0]?.body).toEqual({ url: "https://example.com/barn" });
    expect(sent[0]?.headers["Authorization"]).toBe(`Bearer ${token}`);
  });

  test("sends a file under its hash", async () => {
    const sent: { url: string; init: RequestInit }[] = [];
    const fetch: Fetch = async (url, init) => {
      sent.push({ url, init });
      return new Response(null, { status: 201 });
    };
    await new AccountClient("http://w", fetch).uploadFile(token, "space-1", "a".repeat(64), new Uint8Array([1, 2, 3]));
    expect(sent[0]?.url).toBe(`http://w/spaces/space-1/files/${"a".repeat(64)}`);
    expect(sent[0]?.init.method).toBe("PUT");
    expect(sent[0]?.init.body).toEqual(new Uint8Array([1, 2, 3]));
    expect((sent[0]?.init.headers as Record<string, string>)["Authorization"]).toBe(`Bearer ${token}`);
  });

  test("a file refused says why, with its status", async () => {
    const { fetch } = server(413, { error: "That file is too big: files can be up to 25 MB" });
    const sending = new AccountClient("http://w", fetch).uploadFile(token, "space-1", "a".repeat(64), new Uint8Array([1]));
    await expect(sending).rejects.toMatchObject({ status: 413, message: "That file is too big: files can be up to 25 MB" });
  });

  test("fetches a file's bytes, or nothing for one that isn't there yet", async () => {
    const found: Fetch = async () => new Response(new Uint8Array([4, 5, 6]), { status: 200 });
    expect(await new AccountClient("http://w", found).downloadFile(token, "space-1", "a".repeat(64))).toEqual(new Uint8Array([4, 5, 6]));
    expect(await new AccountClient("http://w", server(404, { error: "There's no such file" }).fetch).downloadFile(token, "space-1", "a".repeat(64))).toBeUndefined();
  });

  test("sets your name, and takes it away", async () => {
    const { fetch, sent } = server(200);
    await new AccountClient("http://w", fetch).setName(token, "Andy");
    await new AccountClient("http://w", fetch).setName(token, null);
    expect(sent.map((s) => [s.url, s.method, s.body])).toEqual([
      ["http://w/me/profile", "PUT", { name: "Andy" }],
      ["http://w/me/profile", "PUT", { name: null }],
    ]);
  });

  test("sets, fetches and removes a photo by its hash", async () => {
    const hash = "b".repeat(64);
    const sent: { url: string; method: string | undefined }[] = [];
    const fetch: Fetch = async (url, init) => {
      sent.push({ url, method: init.method });
      return new Response(init.method === "GET" ? new Uint8Array([7]) : null, { status: 200 });
    };
    const client = new AccountClient("http://w", fetch);
    await client.setPhoto(token, hash, new Uint8Array([7]));
    expect(await client.personPhoto(token, "user-2", hash)).toEqual(new Uint8Array([7]));
    await client.removePhoto(token);
    expect(sent).toEqual([
      { url: `http://w/me/photo/${hash}`, method: "PUT" },
      { url: `http://w/people/user-2/photo/${hash}`, method: "GET" },
      { url: "http://w/me/photo", method: "DELETE" },
    ]);
  });

  test("joins a space with a code", async () => {
    const { fetch, sent } = server(200, { id: "space-1", name: "Us" });
    expect(await new AccountClient("http://w", fetch).redeem(token, "abcde fghjk")).toEqual({ id: "space-1", name: "Us" });
    expect(sent[0]?.url).toBe("http://w/invites/redeem");
    expect(sent[0]?.body).toEqual({ code: "abcde fghjk" });
  });

  test.each([
    ["used", 410, "That invite code has been used"],
    ["already a member", 409, "You're already in that space"],
  ])("a code that can't be redeemed (%s) says why", async (_, status, message) => {
    await expect(new AccountClient("http://w", server(status, { error: message }).fetch).redeem(token, "x")).rejects.toEqual(new AccountError(status, message));
  });

  test("signs out", async () => {
    const { fetch, sent } = server(204);
    await new AccountClient("http://w", fetch).signOut(token);
    expect(sent[0]?.url).toBe("http://w/auth/sign-out");
    expect(sent[0]?.headers["Authorization"]).toBe(`Bearer ${token}`);
  });

  test.each([
    ["the server's message", 401, { error: "Wrong email or password" }, "Wrong email or password"],
    ["no message", 502, undefined, "The server answered 502"],
    ["a message of the wrong shape", 500, { oops: 1 }, "The server answered 500"],
  ])("a refusal carries %s", async (_, status, body, message) => {
    const signingIn = new AccountClient("http://w", server(status, body).fetch, ROUNDS).signIn("sam@example.com", "x");
    await expect(signingIn).rejects.toEqual(new AccountError(status, message));
    await signingIn.catch((error: unknown) => expect((error as AccountError).status).toBe(status));
  });

  test("an answer of the wrong shape is an error, not a session", async () => {
    await expect(new AccountClient("http://w", server(200, { token: 5 }).fetch, ROUNDS).signIn("sam@example.com", "x")).rejects.toThrow();
  });

  test("a session check that can't reach the server says so, rather than signing out", async () => {
    const offline: Fetch = async () => {
      throw new TypeError("Load failed");
    };
    await expect(new AccountClient("http://w", offline).session(token)).rejects.toThrow(TypeError);
  });
});
