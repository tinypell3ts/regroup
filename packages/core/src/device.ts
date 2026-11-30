import { z } from "zod";
import { User } from "./auth";
import { Space } from "./spaces";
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
];

const AccountRow = z.object({ user_id: z.string(), email: z.string() });
const SpaceRow = z.object({ id: z.string(), name: z.string() });
const SettingRow = z.object({ value: z.string() });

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
    const spaces = await this.spaces();
    const [row] = await this.sql.select("SELECT value FROM setting WHERE key = 'current_space'");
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

  /** Forgets the account, its spaces and the settings: signing out. */
  async clear(): Promise<void> {
    await this.sql.batch(["account", "space", "setting"].map((table) => ({ sql: `DELETE FROM ${table}`, params: [] })));
  }

  private replaceSpaces(spaces: readonly Space[]) {
    return [
      { sql: "DELETE FROM space", params: [] },
      ...spaces.map((space, position) => ({ sql: "INSERT INTO space (id, name, position) VALUES (?, ?, ?)", params: [space.id, space.name, position] })),
    ];
  }
}
