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
    const signed = await new AccountClient("http://w", fetch, ROUNDS).signUp(" Sam@Example.com", "correct horse", "Us");
    expect(signed).toEqual({ token, user });
    expect(sent[0]?.url).toBe("http://w/auth/sign-up");
    expect(sent[0]?.method).toBe("POST");
    const key = toBase64(await stretchPassword("correct horse", "sam@example.com", ROUNDS));
    expect(sent[0]?.body).toEqual({ email: "sam@example.com", key, spaceName: "Us" });
    expect(JSON.stringify(sent[0])).not.toContain("correct horse");
  });

  test("leaves the space's name out when there isn't one", async () => {
    const { fetch, sent } = server(201, { token, user });
    await new AccountClient("http://w", fetch, ROUNDS).signUp("sam@example.com", "correct horse");
    expect(Object.keys(sent[0]?.body as object)).toEqual(["email", "key"]);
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
