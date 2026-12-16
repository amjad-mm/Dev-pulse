/**
 * Client-side avatar compression. Keeps every uploaded avatar at or below
 * 250 KB and re-encodes to WebP (JPEG fallback) so the data URL stays small
 * enough to store alongside the profile row.
 */

const MAX_BYTES = 250 * 1024;
const MAX_DIMENSION = 640;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That image could not be read.'));
    };
    image.src = url;
  });
}

function canvasToDataUrl(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): string {
  return canvas.toDataURL(type, quality);
}

function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return dataUrl.length;
  const base64 = dataUrl.slice(comma + 1);
  return Math.floor((base64.length * 3) / 4);
}

export async function compressAvatarImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Choose a PNG, JPG, or WebP image.');
  }
  const image = await loadImage(file);
  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot process images.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);

  const supportsWebp = canvas
    .toDataURL('image/webp')
    .startsWith('data:image/webp');
  const type = supportsWebp ? 'image/webp' : 'image/jpeg';

  let quality = 0.9;
  let dataUrl = canvasToDataUrl(canvas, type, quality);
  while (dataUrlBytes(dataUrl) > MAX_BYTES && quality > 0.35) {
    quality -= 0.1;
    dataUrl = canvasToDataUrl(canvas, type, quality);
  }

  // Extremely detailed photos can still exceed the cap at the lowest quality;
  // shrink the canvas once and retry before giving up.
  if (dataUrlBytes(dataUrl) > MAX_BYTES) {
    const smaller = document.createElement('canvas');
    smaller.width = Math.max(1, Math.round(width * 0.7));
    smaller.height = Math.max(1, Math.round(height * 0.7));
    const smallContext = smaller.getContext('2d');
    if (smallContext) {
      smallContext.imageSmoothingQuality = 'high';
      smallContext.drawImage(canvas, 0, 0, smaller.width, smaller.height);
      dataUrl = canvasToDataUrl(smaller, type, 0.6);
    }
  }

  if (dataUrlBytes(dataUrl) > MAX_BYTES) {
    throw new Error('That image is too detailed. Try a smaller or simpler photo.');
  }

  return dataUrl;
}

export function describeDataUrlSize(dataUrl: string): string {
  const bytes = dataUrlBytes(dataUrl);
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}
