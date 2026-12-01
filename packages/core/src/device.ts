import { z } from "zod";
import { User } from "./auth";
import { Member, Space } from "./spaces";
import { migrate, type Sql } from "./store";

// What a device keeps that isn't any one space's: the account signed in
// on it and the spaces that account is in, so the app opens straight
// into your data offline. Each space's own data is in a database of its
// own. The session token isn't here: it's in the keychain.

// Each entry upgrades the schema by one version. Never edit one that has
// shipped: add another.
export const DEVICE_MIGRATIONS: readonly (readonly string[])[] = [
  [
    // At most one row: the signed-in account.
    `CREATE TABLE account (user_id TEXT NOT NULL, email TEXT NOT NULL)`,
    `CREATE TABLE space (id TEXT PRIMARY KEY, name TEXT NOT NULL, position INTEGER NOT NULL)`,
    `CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  ],
  [
    // Who's in each space, so comments can say who wrote them offline.
    `CREATE TABLE member (space_id TEXT NOT NULL, user_id TEXT NOT NULL, email TEXT NOT NULL, PRIMARY KEY (space_id, user_id))`,
  ],
  [
    // Their own names and photos, as each space's members list last said.
    `ALTER TABLE member ADD COLUMN name TEXT`,
    `ALTER TABLE member ADD COLUMN photo_hash TEXT`,
  ],
];

const AccountRow = z.object({ user_id: z.string(), email: z.string() });
const SpaceRow = z.object({ id: z.string(), name: z.string() });
const SettingRow = z.object({ value: z.string() });
const MemberRow = z
  .object({ user_id: z.string(), email: z.string(), name: z.string().nullable(), photo_hash: z.string().nullable() })
  .transform((r): Member => ({ id: r.user_id, email: r.email, name: r.name, photoHash: r.photo_hash }));

export class DeviceStore {
  private constructor(private readonly sql: Sql) {}

  static async open(sql: Sql): Promise<DeviceStore> {
    await migrate(sql, DEVICE_MIGRATIONS);
    return new DeviceStore(sql);
  }

  /** The account signed in on this device, if any. */
  async account(): Promise<User | undefined> {
    const [row] = await this.sql.select("SELECT user_id, email FROM account LIMIT 1");
    if (row === undefined) return undefined;
    const { user_id, email } = AccountRow.parse(row);
    return User.parse({ id: user_id, email });
  }

  /** The account's spaces, in the order the server gave them. */
  async spaces(): Promise<Space[]> {
    const rows = await this.sql.select("SELECT id, name FROM space ORDER BY position");
    return rows.map((row) => Space.parse(SpaceRow.parse(row)));
  }

  /** Records who signed in and their spaces, replacing whatever was here. */
  async signedIn(user: User, spaces: readonly Space[]): Promise<void> {
    await this.sql.batch([
      { sql: "DELETE FROM account", params: [] },
      { sql: "INSERT INTO account (user_id, email) VALUES (?, ?)", params: [user.id, user.email] },
      ...this.replaceSpaces(spaces),
    ]);
  }

  /** Replaces the list of spaces, as the server now has it. */
  async setSpaces(spaces: readonly Space[]): Promise<void> {
    await this.sql.batch(this.replaceSpaces(spaces));
  }

  /** The space the app shows: the one last chosen if it's still in the list, otherwise the first. */
  async currentSpace(): Promise<Space | undefined> {
    // Side by side, as both are on the way to the app's first draw.
    const [spaces, [row]] = await Promise.all([this.spaces(), this.sql.select("SELECT value FROM setting WHERE key = 'current_space'")]);
    const chosen = row === undefined ? undefined : SettingRow.parse(row).value;
    return spaces.find((space) => space.id === chosen) ?? spaces[0];
  }

  async chooseSpace(spaceId: string): Promise<void> {
    await this.sql.batch([
      {
        sql: "INSERT INTO setting (key, value) VALUES ('current_space', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        params: [spaceId],
      },
    ]);
  }

  /** Who's in a space, as last heard from the server. */
  async members(spaceId: string): Promise<Member[]> {
    const rows = await this.sql.select("SELECT user_id, email, name, photo_hash FROM member WHERE space_id = ? ORDER BY email", [spaceId]);
    return rows.map((row) => MemberRow.parse(row));
  }

  /** Replaces who's in a space, as the server now has it. */
  async setMembers(spaceId: string, members: readonly Member[]): Promise<void> {
    await this.sql.batch([
      { sql: "DELETE FROM member WHERE space_id = ?", params: [spaceId] },
      ...members.map((m) => ({
        sql: "INSERT INTO member (space_id, user_id, email, name, photo_hash) VALUES (?, ?, ?, ?, ?)",
        params: [spaceId, m.id, m.email, m.name ?? null, m.photoHash ?? null],
      })),
    ]);
  }

  /** Forgets the account, its spaces, their members and the settings: signing out. */
  async clear(): Promise<void> {
    await this.sql.batch(["account", "space", "member", "setting"].map((table) => ({ sql: `DELETE FROM ${table}`, params: [] })));
  }

  private replaceSpaces(spaces: readonly Space[]) {
    return [
      { sql: "DELETE FROM space", params: [] },
      ...spaces.map((space, position) => ({ sql: "INSERT INTO space (id, name, position) VALUES (?, ?, ?)", params: [space.id, space.name, position] })),
    ];
  }
}
