import { LocalStore } from "@tiny-planner/core";
import { tauriSql } from "./sql";

// Until accounts and spaces exist, every device uses the one development
// space (it must match DEV_SPACE_ID in apps/worker/wrangler.jsonc) and one user.
export const DEV_SPACE_ID = "0193f6c2-7a1e-7c3d-9f00-1a2b3c4d5e6f";
const DEV_USER_ID = "dev";

let opening: Promise<LocalStore> | undefined;

// Opened once for the whole app: opening runs migrations, which mustn't
// run twice at the same time (React's StrictMode mounts effects twice).
export function openStore(): Promise<LocalStore> {
  opening ??= LocalStore.open(tauriSql, { spaceId: DEV_SPACE_ID, userId: DEV_USER_ID });
  return opening;
}
