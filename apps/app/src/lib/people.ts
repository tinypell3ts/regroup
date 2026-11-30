import { AccountClient, MAX_PHOTO_BYTES, hashOf, photoSquare, type Member } from "@regroup/core";
import { useEffect, useState } from "react";
import { refreshMembers, signedInToken } from "./account";
import { localFiles } from "./files";
import { jpegOf } from "./previews";
import { HTTP_BASE } from "./server";
import { currentSpaceId } from "./store";

// Your own name and photo, set through the Worker (they're the account's,
// not a space's), and everyone's photos, kept on this device by hash so
// they show offline once seen.

const worker = new AccountClient(HTTP_BASE);
const photos = localFiles("people");

/** Sets your name, or takes it away when it's empty. */
export async function setMyName(name: string): Promise<void> {
  await worker.setName(await signedInToken(), name.trim() === "" ? null : name.trim());
  await refreshMembers(currentSpaceId());
}

/** Makes the middle of this photo, as a small square, yours. Says why not, if it can't. */
export async function setMyPhoto(photo: File): Promise<string | undefined> {
  const square = await jpegOf(photo, photoSquare);
  if (!square) return "That photo can't be read on this device. Try another.";
  if (square.byteLength > MAX_PHOTO_BYTES) return "That photo is too big. Try another.";
  const hash = await hashOf(square);
  await photos.write(hash, square);
  await worker.setPhoto(await signedInToken(), hash, square);
  await refreshMembers(currentSpaceId());
  return undefined;
}

/** Back to your initials. */
export async function removeMyPhoto(): Promise<void> {
  await worker.removePhoto(await signedInToken());
  await refreshMembers(currentSpaceId());
}

/** Someone's photo, to show: from this device, else fetched once and kept; undefined without one. */
export function usePhotoUrl(person: Pick<Member, "id" | "photoHash"> | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  const id = person?.id;
  const hash = person?.photoHash;
  useEffect(() => {
    if (!id || !hash) return;
    let live = true;
    let made: string | undefined;
    void (async () => {
      let bytes = (await photos.has(hash)) ? await photos.read(hash) : undefined;
      if (!bytes) {
        const fetched = await worker.personPhoto(await signedInToken(), id, hash);
        // Kept only if it's what its hash says.
        if (!fetched || (await hashOf(fetched)) !== hash) return;
        await photos.write(hash, fetched);
        bytes = fetched;
      }
      if (!live) return;
      made = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
      setUrl(made);
    })().catch(() => undefined); // Offline: initials until it can be fetched.
    return () => {
      live = false;
      setUrl(undefined);
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, hash]);
  return url;
}
