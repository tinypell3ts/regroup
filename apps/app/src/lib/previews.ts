import { previewSize } from "@regroup/core";

// A photo's preview: a small JPEG, made on the device with the web view's
// own image decoding, turned the right way up. A photo it can't read
// (HEIC on Android, say) gets none, and shows by its name instead.

/** A preview's bytes, or undefined if this device can't read the photo. */
export async function makePreview(photo: Blob): Promise<Uint8Array<ArrayBuffer> | undefined> {
  try {
    const bitmap = await createImageBitmap(photo, { imageOrientation: "from-image" });
    const { width, height } = previewSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    // A screenshot with see-through parts would come out black as a JPEG.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const preview = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.8));
    return preview ? new Uint8Array(await preview.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  }
}
