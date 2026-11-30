import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { DeviceStore } from "./device";
import { bunSql } from "./test-sql";

const sam = { id: "0193f6c2-0000-7000-8000-000000000001", email: "sam@example.com" };
const us = { id: "0193f6c2-0000-7000-8000-0000000000aa", name: "Us" };
const me = { id: "0193f6c2-0000-7000-8000-0000000000bb", name: "Me" };

describe("DeviceStore", () => {
  test("a new device has no account and no spaces", async () => {
    const device = await DeviceStore.open(bunSql());
    expect(await device.account()).toBeUndefined();
    expect(await device.spaces()).toEqual([]);
    expect(await device.currentSpace()).toBeUndefined();
  });

  test("keeps who signed in and their spaces in order", async () => {
    const device = await DeviceStore.open(bunSql());
    await device.signedIn(sam, [me, us]);
    expect(await device.account()).toEqual(sam);
    expect(await device.spaces()).toEqual([me, us]);
  });

  test("signing in again replaces the account and spaces", async () => {
    const device = await DeviceStore.open(bunSql());
    await device.signedIn(sam, [me, us]);
    const alex = { id: "0193f6c2-0000-7000-8000-000000000002", email: "alex@example.com" };
    await device.signedIn(alex, [us]);
    expect(await device.account()).toEqual(alex);
    expect(await device.spaces()).toEqual([us]);
  });

  test.each([
    ["nothing chosen", undefined, [me, us], me],
    ["a space chosen", us.id, [me, us], us],
    ["a space chosen that's no longer in the list", us.id, [me], me],
    ["no spaces", us.id, [], undefined],
  ])("the current space with %s", async (_, chosen, spaces, expected) => {
    const device = await DeviceStore.open(bunSql());
    await device.signedIn(sam, spaces);
    if (chosen !== undefined) await device.chooseSpace(chosen);
    expect(await device.currentSpace()).toEqual(expected);
  });

  test("setSpaces replaces only the list", async () => {
    const device = await DeviceStore.open(bunSql());
    await device.signedIn(sam, [me]);
    await device.setSpaces([us, me]);
    expect(await device.spaces()).toEqual([us, me]);
    expect(await device.account()).toEqual(sam);
  });

  test("clear forgets everything", async () => {
    const device = await DeviceStore.open(bunSql());
    await device.signedIn(sam, [me, us]);
    await device.chooseSpace(us.id);
    await device.clear();
    expect(await device.account()).toBeUndefined();
    expect(await device.spaces()).toEqual([]);
    await device.signedIn(sam, [me, us]);
    expect(await device.currentSpace()).toEqual(me);
  });

  test("keeps it all when opened again", async () => {
    const db = new Database(":memory:");
    await (await DeviceStore.open(bunSql(db))).signedIn(sam, [us]);
    const again = await DeviceStore.open(bunSql(db));
    expect(await again.account()).toEqual(sam);
    expect(await again.spaces()).toEqual([us]);
  });

  test("keeps who's in each space, replaced as the server says, and forgets them on signing out", async () => {
    const device = await DeviceStore.open(bunSql());
    await device.setMembers("us", [
      { id: "user-2", email: "lily@example.com" },
      { id: "user-1", email: "andy@example.com" },
    ]);
    await device.setMembers("me", [{ id: "user-1", email: "andy@example.com" }]);
    expect((await device.members("us")).map((m) => m.email)).toEqual(["andy@example.com", "lily@example.com"]);
    await device.setMembers("us", [{ id: "user-1", email: "andy@example.com" }]);
    expect(await device.members("us")).toEqual([{ id: "user-1", email: "andy@example.com", name: null, photoHash: null }]);
    await device.setMembers("us", [{ id: "user-1", email: "andy@example.com", name: "Andy", photoHash: "ab".repeat(32) }]);
    expect(await device.members("us")).toEqual([{ id: "user-1", email: "andy@example.com", name: "Andy", photoHash: "ab".repeat(32) }]);
    await device.clear();
    expect(await device.members("me")).toEqual([]);
  });
});
