export const AVATAR_MAX_SOURCE_BYTES = 25 * 1024 * 1024;
export const AVATAR_OUTPUT_SIZE = 256;
export const AVATAR_OUTPUT_QUALITY = 0.85;

export const AVATAR_TOO_LARGE_ERROR = "Файл слишком большой — до 25 МБ";
export const AVATAR_DECODE_ERROR =
  "Не удалось прочитать это изображение. Попробуйте другое фото или сохраните его в JPG.";
export const AVATAR_EXPORT_ERROR = "Не удалось обработать изображение";

/** Mobile canvases run out of memory well before this; 108 MP phone photos must be shrunk first. */
const MAX_DECODE_PIXELS = 40_000_000;
/** Highest allowed ratio of exported pixels per source pixel. */
const MAX_UPSAMPLE = 4;
/** Zoom headroom above cover-fit. */
const MAX_ZOOM_STEPS = 4;

export function validateAvatarFile(file: File): string | null {
  if (file.size > AVATAR_MAX_SOURCE_BYTES) return AVATAR_TOO_LARGE_ERROR;
  return null;
}

export interface CropSource {
  source: CanvasImageSource;
  width: number;
  height: number;
}

export interface DecodedImage extends CropSource {
  release: () => void;
}

/**
 * Transform of the source image over the crop square, in "crop square" units:
 * `scale` is crop-squares per source pixel, the offsets move the image centre
 * away from the crop centre. Unit-based, so the same numbers drive the on-screen
 * preview and the exported bitmap at any pixel size.
 */
export interface CropTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface CropScaleRange {
  min: number;
  max: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function fitWithin(width: number, height: number, maxPixels: number) {
  const ratio = Math.sqrt(maxPixels / (width * height));
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

/** Scale at which the shorter side of the image exactly covers the crop square. */
export function coverScale(width: number, height: number): number {
  return 1 / Math.max(1, Math.min(width, height));
}

export function cropScaleRange(
  width: number,
  height: number,
  outputSize: number = AVATAR_OUTPUT_SIZE,
): CropScaleRange {
  const min = coverScale(width, height);
  const upsampleCap = MAX_UPSAMPLE / outputSize;
  return { min, max: Math.max(min, Math.min(min * MAX_ZOOM_STEPS, upsampleCap)) };
}

/** Keeps scale inside the range and the image fully covering the crop square. */
export function clampCropTransform(
  image: { width: number; height: number },
  transform: CropTransform,
  range: CropScaleRange,
): CropTransform {
  const scale = clamp(transform.scale, range.min, range.max);
  const limitX = Math.max(0, (image.width * scale - 1) / 2);
  const limitY = Math.max(0, (image.height * scale - 1) / 2);
  return {
    scale,
    offsetX: clamp(transform.offsetX, -limitX, limitX),
    offsetY: clamp(transform.offsetY, -limitY, limitY),
  };
}

/**
 * Single source of truth for the crop geometry: where to draw the source image
 * so the crop square of side `unit` centred on (`centerX`, `centerY`) shows
 * exactly the region described by `transform`.
 */
export function cropDrawRect(
  image: { width: number; height: number },
  transform: CropTransform,
  unit: number,
  centerX: number,
  centerY: number,
) {
  const dw = image.width * transform.scale * unit;
  const dh = image.height * transform.scale * unit;
  return {
    dx: centerX + transform.offsetX * unit - dw / 2,
    dy: centerY + transform.offsetY * unit - dh / 2,
    dw,
    dh,
  };
}

export function centeredCropTransform(
  width: number,
  height: number,
  outputSize: number = AVATAR_OUTPUT_SIZE,
): CropTransform {
  return { scale: cropScaleRange(width, height, outputSize).min, offsetX: 0, offsetY: 0 };
}

async function decodeWithImageBitmap(file: File): Promise<DecodedImage> {
  // imageOrientation: "from-image" applies the EXIF rotation of phone photos.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  if (!bitmap.width || !bitmap.height) {
    bitmap.close();
    throw new Error(AVATAR_DECODE_ERROR);
  }
  if (bitmap.width * bitmap.height <= MAX_DECODE_PIXELS) {
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => bitmap.close(),
    };
  }
  const target = fitWithin(bitmap.width, bitmap.height, MAX_DECODE_PIXELS);
  try {
    const resized = await createImageBitmap(bitmap, {
      resizeWidth: target.width,
      resizeHeight: target.height,
      resizeQuality: "high",
    });
    return {
      source: resized,
      width: resized.width,
      height: resized.height,
      release: () => resized.close(),
    };
  } finally {
    bitmap.close();
  }
}

async function decodeWithImageElement(file: File): Promise<DecodedImage> {
  const objectUrl = URL.createObjectURL(file);
  let element: HTMLImageElement;
  try {
    element = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(AVATAR_DECODE_ERROR));
      img.src = objectUrl;
    });
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }

  const width = element.naturalWidth;
  const height = element.naturalHeight;
  if (!width || !height) {
    URL.revokeObjectURL(objectUrl);
    throw new Error(AVATAR_DECODE_ERROR);
  }
  if (width * height <= MAX_DECODE_PIXELS) {
    return { source: element, width, height, release: () => URL.revokeObjectURL(objectUrl) };
  }

  const target = fitWithin(width, height, MAX_DECODE_PIXELS);
  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    URL.revokeObjectURL(objectUrl);
    throw new Error(AVATAR_DECODE_ERROR);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(element, 0, 0, target.width, target.height);
  URL.revokeObjectURL(objectUrl);
  return {
    source: canvas,
    width: target.width,
    height: target.height,
    release: () => {
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}

export async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      return await decodeWithImageBitmap(file);
    } catch {
      // createImageBitmap rejects both on codecs the browser cannot decode (HEIC)
      // and on older Safari that does not know the imageOrientation option. The
      // <img> path below covers the second case; for the first it fails as well
      // and the caller ends up with AVATAR_DECODE_ERROR.
    }
  }
  return decodeWithImageElement(file);
}

export async function exportCrop(
  image: CropSource,
  transform: CropTransform,
  outputSize: number = AVATAR_OUTPUT_SIZE,
  quality: number = AVATAR_OUTPUT_QUALITY,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(AVATAR_EXPORT_ERROR);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // JPEG has no alpha channel: transparent PNG areas would turn black.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outputSize, outputSize);

  const rect = cropDrawRect(image, transform, outputSize, outputSize / 2, outputSize / 2);
  ctx.drawImage(image.source, rect.dx, rect.dy, rect.dw, rect.dh);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", quality);
  });
  if (!blob) throw new Error(AVATAR_EXPORT_ERROR);
  return blob;
}
