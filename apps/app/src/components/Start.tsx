import { useEffect, useState } from "react";
import { App } from "@/App";
import type { Account } from "@/components/AccountMenu";
import { SignIn } from "@/components/SignIn";
import { checkSession, savedSession } from "@/lib/account";
import { openSpace, openStore } from "@/lib/store";
import { stopSync, syncOtherSpaces } from "@/lib/sync";
import { markStartup } from "@/lib/startup";

type State = { kind: "starting" } | { kind: "signed-out"; email?: string; notice?: string } | { kind: "signed-in"; account: Account };

// What the app opens to: your data if this device is signed in, with or
// without a connection, otherwise the sign-in screen. Once online, it
// checks the session is still live; if it has ended, you sign in again,
// and the data on the device stays.
export function Start() {
  const [state, setState] = useState<State>({ kind: "starting" });

  useEffect(() => {
    let live = true;
    void (async () => {
      const session = await savedSession();
      markStartup("session");
      if (!live) return;
      if (!session) return setState({ kind: "signed-out" });
      openSpace(session.space.id, session.user.id);
      // Its database starts opening now, while the app draws, rather than once What's on asks.
      openStore().catch(() => undefined);
      setState({ kind: "signed-in", account: { email: session.user.email, space: session.space, spaces: session.spaces } });
      syncOtherSpaces(session.spaces.map((space) => space.id));
      if ((await checkSession(session)) === "ended" && live) {
        stopSync();
        setState({ kind: "signed-out", email: session.user.email, notice: "You've been signed out. Sign in again to keep everything up to date." });
      }
    })().catch((e: unknown) => {
      console.error("starting:", e);
      if (live) setState({ kind: "signed-out" });
    });
    return () => {
      live = false;
    };
  }, []);

  if (state.kind === "starting") return null;
  if (state.kind === "signed-out") return <SignIn email={state.email} notice={state.notice} />;
  return <App account={state.account} />;
}
