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

// Photos read from this device, by hash, each once while the app runs, so
// a person shown in several places is read once, and shows at once after.
const onDevice = new Map<string, Promise<string | undefined>>();

function readOnDevice(hash: string): Promise<string | undefined> {
  let read = onDevice.get(hash);
  if (!read) {
    read = (async () => ((await photos.has(hash)) ? URL.createObjectURL(new Blob([await photos.read(hash)], { type: "image/jpeg" })) : undefined))().catch(
      () => undefined,
    );
    onDevice.set(hash, read);
  }
  return read;
}

// A photo this device doesn't have yet: fetched once and kept, if it's what its hash says.
async function fetchAndKeep(id: string, hash: string): Promise<string | undefined> {
  const fetched = await worker.personPhoto(await signedInToken(), id, hash);
  if (!fetched || (await hashOf(fetched)) !== hash) return undefined;
  await photos.write(hash, fetched);
  onDevice.delete(hash);
  return readOnDevice(hash);
}

/**
 * Someone's photo, to show: from this device, else fetched and kept. And
 * whether this device has looked yet, so a photo on its way isn't stood in
 * for by initials that change a moment later. (One that has to be fetched
 * shows initials until it comes.)
 */
export function usePhoto(person: Pick<Member, "id" | "photoHash"> | undefined): { url: string | undefined; looked: boolean } {
  const id = person?.id;
  const hash = person?.photoHash ?? undefined;
  const [found, setFound] = useState<{ hash: string; url: string | undefined }>();
  useEffect(() => {
    if (!id || !hash) return;
    let live = true;
    void readOnDevice(hash).then(async (url) => {
      if (!live) return;
      setFound({ hash, url });
      if (url) return;
      // Offline: initials until it can be fetched.
      const fetched = await fetchAndKeep(id, hash).catch(() => undefined);
      if (live && fetched) setFound({ hash, url: fetched });
    });
    return () => {
      live = false;
    };
  }, [id, hash]);
  const current = found?.hash === hash ? found : undefined;
  return { url: current?.url, looked: !hash || current !== undefined };
}
