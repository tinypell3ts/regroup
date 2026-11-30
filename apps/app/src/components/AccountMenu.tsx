import type { Space } from "@regroup/core";
import { Check, ChevronsUpDown, Cloud, CloudOff, LogIn, LogOut, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { SpaceInvites } from "@/components/SpaceInvites";
import { signOut, switchSpace } from "@/lib/account";
import { useBackButton } from "@/lib/back";
import { onCommand, runCommand } from "@/lib/commands";
import { useSync } from "@/lib/sync";
import { BLACK, WHITE, useTheme, showTheme } from "@/lib/theme";
import { useStoreQuery } from "@/lib/use-store-query";

export type Account = { email: string; space: Space; spaces: readonly Space[] };

// The space you're in and who you're signed in as, with your other spaces
// to switch to, and signing out. Signing out always asks first, since signing out deletes this device's copy of
// your data, and anything not yet synced with it.
export function AccountMenu({ account }: { account: Account }) {
  const theme = useTheme();
  const [asking, setAsking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const waiting = useStoreQuery(async (store) => (await store.outbox()).length, []) ?? 0;
  const { sync, status } = useSync();
  useBackButton(asking, () => setAsking(false));
  useEffect(() => onCommand("sign-out", () => setAsking(true)), []);

  const confirm = () => {
    setSigningOut(true);
    signOut().catch((e: unknown) => {
      console.error("signing out:", e);
      setSigningOut(false);
    });
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton data-tap size="lg" className="gap-2">
              <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                <span className="truncate font-medium">{account.space.name}</span>
                <span className="truncate text-muted-foreground">{account.email}</span>
              </span>
              <ChevronsUpDown className="text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-52">
            <DropdownMenuLabel className="text-muted-foreground">Spaces</DropdownMenuLabel>
            {account.spaces.map((space) => (
              <DropdownMenuItem key={space.id} onSelect={() => space.id !== account.space.id && void switchSpace(space.id)}>
                <span className="flex-1 truncate">{space.name}</span>
                {space.id === account.space.id && <Check />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onSelect={() => runCommand("invite")}>
              <UserPlus />
              Invite to {account.space.name}…
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => runCommand("join-space")}>
              <LogIn />
              Join a space…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {/* Changes keep saving on this device, and go online when you do. */}
            <DropdownMenuItem disabled={!sync} onSelect={() => (status === "offline" ? sync?.start() : sync?.stop())}>
              {status === "offline" ? <Cloud /> : <CloudOff />}
              {status === "offline" ? "Go back online" : "Work offline"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-muted-foreground">Theme</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme.kind} onValueChange={(kind) => showTheme(kind === "white" ? WHITE : BLACK)}>
              <DropdownMenuRadioItem value="black">Black</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="white">White</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="truncate text-muted-foreground">{account.email}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => setAsking(true)}>
              <LogOut />
              Sign out…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>

      <SpaceInvites space={account.space} />
      <Dialog open={asking} onOpenChange={(open) => !signingOut && setAsking(open)}>
        <DialogContent showCloseButton={false} className="max-w-sm">
          <DialogTitle>Sign out?</DialogTitle>
          <DialogDescription>
            Your plans stay safe online. This device just forgets them until you sign in again.
            {waiting > 0 && (
              <strong className="mt-2 block font-medium text-destructive">
                {waiting === 1 ? "1 change hasn't" : `${waiting} changes haven't`} been saved online yet, and will be lost.
              </strong>
            )}
          </DialogDescription>
          <DialogFooter>
            <DialogClose asChild>
              <Button data-tap variant="outline" disabled={signingOut}>
                Cancel
              </Button>
            </DialogClose>
            <Button data-tap variant="destructive" onClick={confirm} disabled={signingOut}>
              {signingOut ? "Signing out…" : "Sign out"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarMenu>
  );
}
