import { AccountError } from "@regroup/core";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MIN_PASSWORD_LENGTH, signIn } from "@/lib/account";
import { readyToShow } from "@/lib/startup";

type Props = {
  /** The email to start with: the account whose session ended. */
  email?: string;
  /** Why you're being asked, if it's not your first time. */
  notice?: string;
};

// Signing in or up: the first thing on a device nobody has signed in on,
// and after a session ends. Stretching the password takes a moment, so
// the button says what's happening.
export function SignIn({ email: startEmail = "", notice }: Props) {
  // On Android, the splash screen gives way to this.
  useEffect(readyToShow, []);
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState(startEmail);
  const [password, setPassword] = useState("");
  const [spaceName, setSpaceName] = useState("");
  const [signupKey, setSignupKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const signingUp = mode === "sign-up";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (signingUp && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      // On success the app starts again, signed in.
      await signIn(mode, email, password, signupKey, spaceName.trim() || undefined);
    } catch (failure) {
      setError(
        !(failure instanceof AccountError)
          ? "Can't connect right now. Check your internet and try again."
          : failure.status === 400
            ? "That doesn't look like an email address."
            : `${failure.message}.`,
      );
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(signingUp ? "sign-in" : "sign-up");
    setError(undefined);
  };

  return (
    <main className="relative flex min-h-svh items-center justify-center bg-background px-4">
      {/* On macOS, the window is dragged by its top edge. */}
      <div data-tauri-drag-region className="absolute inset-x-0 top-0 hidden h-11 mac:block" />
      <form onSubmit={submit} className="flex w-full max-w-xs flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1 text-center">
          <h1 className="text-lg font-medium">{signingUp ? "Create your account" : "Sign in to Regroup"}</h1>
          <p className="text-muted-foreground">{notice ?? (signingUp ? "You'll need the sign-up code you were given." : "Your plans, on every device.")}</p>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-muted-foreground">Email</span>
          <Input data-tap type="email" autoComplete="email" autoCapitalize="none" autoFocus={startEmail === ""} required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-muted-foreground">Password</span>
          <Input
            data-tap
            type="password"
            autoComplete={signingUp ? "new-password" : "current-password"}
            autoFocus={startEmail !== ""}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {signingUp && (
          <label className="flex flex-col gap-1.5">
            <span className="text-muted-foreground">Sign-up code</span>
            <Input
              data-tap
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="ABCDE-FGHJK"
              className="font-mono tracking-widest uppercase"
              value={signupKey}
              onChange={(e) => setSignupKey(e.target.value)}
            />
          </label>
        )}
        {signingUp && (
          <label className="flex flex-col gap-1.5">
            <span className="text-muted-foreground">Name your first space</span>
            <Input data-tap placeholder="My space" maxLength={60} value={spaceName} onChange={(e) => setSpaceName(e.target.value)} />
          </label>
        )}

        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}

        <Button data-tap type="submit" size="lg" disabled={busy || email.trim() === "" || password === "" || (signingUp && signupKey.trim() === "")}>
          {busy ? (signingUp ? "Creating your account…" : "Signing in…") : signingUp ? "Create account" : "Sign in"}
        </Button>
        <Button data-tap type="button" variant="link" size="sm" onClick={switchMode} disabled={busy}>
          {signingUp ? "Have an account? Sign in" : "New here? Create an account"}
        </Button>
      </form>
    </main>
  );
}
