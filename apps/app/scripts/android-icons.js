// Makes the Android launcher icons from the layers in
// src-tauri/icons/source: android-foreground.png (the planet, transparent
// around it), android-background.png (edge to edge) and
// android-monochrome.png (a white silhouette, for themed icons), each
// 1024px square. Run on macOS, from apps/app:
//
//   osascript -l JavaScript scripts/android-icons.js
//
// Android shows only the middle 72/108 of an adaptive icon, and only the
// middle 66/108 in every shape, so the planet is scaled to FOREGROUND_SCALE
// to keep it inside. Writes the adaptive layers and the older square and
// round icons into every mipmap density of the Android project.
ObjC.import("AppKit");

const FOREGROUND_SCALE = 0.82;
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

function run() {
  const here = $.NSFileManager.defaultManager.currentDirectoryPath.js;
  const source = `${here}/src-tauri/icons/source`;
  const res = `${here}/src-tauri/gen/android/app/src/main/res`;
  const load = (name) => {
    const image = $.NSImage.alloc.initWithContentsOfFile(`${source}/${name}`);
    if (image.isNil()) throw new Error(`can't read ${source}/${name}`);
    return image;
  };
  const background = load("android-background.png");
  const foreground = load("android-foreground.png");
  const monochrome = load("android-monochrome.png");

  for (const [density, scale] of Object.entries(DENSITIES)) {
    const dir = `${res}/mipmap-${density}`;
    const layer = Math.round(108 * scale);
    const legacy = Math.round(48 * scale);
    png(`${dir}/ic_launcher_background.png`, layer, (rect) => draw(background, rect, 1));
    png(`${dir}/ic_launcher_foreground.png`, layer, (rect) => draw(foreground, rect, FOREGROUND_SCALE));
    png(`${dir}/ic_launcher_monochrome.png`, layer, (rect) => draw(monochrome, rect, FOREGROUND_SCALE));
    // Older launchers (before Android 8) take one finished image: the
    // layers' visible middle, in a rounded square or a circle.
    for (const [name, clip] of [
      ["ic_launcher.png", (r) => $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(r, r.size.width * 0.22, r.size.width * 0.22)],
      ["ic_launcher_round.png", (r) => $.NSBezierPath.bezierPathWithOvalInRect(r)],
    ]) {
      png(`${dir}/${name}`, legacy, (rect) => {
        clip(rect).addClip;
        const full = rect.size.width * (108 / 72);
        const layerRect = $.NSMakeRect((rect.size.width - full) / 2, (rect.size.height - full) / 2, full, full);
        draw(background, layerRect, 1);
        draw(foreground, layerRect, FOREGROUND_SCALE);
      });
    }
  }
  return "Android icons written";
}

// Draws `image` centred in `rect`, at `scale` of its size.
function draw(image, rect, scale) {
  const w = rect.size.width * scale;
  const h = rect.size.height * scale;
  const x = rect.origin.x + (rect.size.width - w) / 2;
  const y = rect.origin.y + (rect.size.height - h) / 2;
  image.drawInRectFromRectOperationFraction($.NSMakeRect(x, y, w, h), $.NSZeroRect, $.NSCompositingOperationSourceOver, 1);
}

// A transparent `size`px square, drawn by `paint`, saved as PNG at `path`.
function png(path, size, paint) {
  const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, size, size, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0,
  );
  $.NSGraphicsContext.saveGraphicsState;
  const context = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
  context.imageInterpolation = $.NSImageInterpolationHigh;
  $.NSGraphicsContext.setCurrentContext(context);
  paint($.NSMakeRect(0, 0, size, size));
  $.NSGraphicsContext.restoreGraphicsState;
  if (!rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $()).writeToFileAtomically(path, true)) throw new Error(`can't write ${path}`);
}
