import { previewSize } from "@regroup/core";

// A photo's preview: a small JPEG, made on the device with the web view's
// own image decoding, turned the right way up. A photo it can't read
// (HEIC on Android, say) gets none, and shows by its name instead.

/** A preview's bytes, or undefined if this device can't read the photo. */
export async function makePreview(photo: Blob): Promise<Uint8Array<ArrayBuffer> | undefined> {
  return jpegOf(photo, (width, height) => {
    const size = previewSize(width, height);
    return { from: { x: 0, y: 0, width, height }, to: size };
  });
}

type Area = { x: number; y: number; width: number; height: number };
type Fit = (width: number, height: number) => { from: Area; to: { width: number; height: number } };

/** Part of a photo drawn at a size as a JPEG; undefined if this device can't read the photo. */
export async function jpegOf(photo: Blob, fit: Fit): Promise<Uint8Array<ArrayBuffer> | undefined> {
  try {
    const bitmap = await createImageBitmap(photo, { imageOrientation: "from-image" });
    const { from, to } = fit(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = to.width;
    canvas.height = to.height;
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    // A screenshot with see-through parts would come out black as a JPEG.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, to.width, to.height);
    context.drawImage(bitmap, from.x, from.y, from.width, from.height, 0, 0, to.width, to.height);
    bitmap.close();
    const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.8));
    return jpeg ? new Uint8Array(await jpeg.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  }
}
