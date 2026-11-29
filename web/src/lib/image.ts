// Phone cameras produce 4–12 MB photos. Re-encoding them in the browser (max ~2,000 px, JPEG)
// shrinks them to well under 1.5 MB, applies the camera's rotation, and drops EXIF data
// such as GPS location — before anything is uploaded over a slow connection.

const IMAGE_TYPES = /^image\/(jpeg|jpg|png|webp|heic|heif)$/i;
const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|heic|heif)$/i;

export const isImageFile = (file: File) => IMAGE_TYPES.test(file.type) || (!file.type && IMAGE_EXTENSIONS.test(file.name));
export const isPdfFile = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
    } catch {
      /* fall back to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  await image.decode();
  return { source: image, width: image.naturalWidth, height: image.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/** Returns a compressed JPEG for images; other files (PDFs) are returned unchanged. */
export async function prepareFile(file: File, maxSide: number): Promise<File> {
  if (!isImageFile(file)) return file;
  try {
    const image = await decode(file);
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image.source, 0, 0, width, height);
    image.done();

    let blob = await toBlob(canvas, 0.82);
    if (blob && blob.size > 1.5 * 1024 * 1024) blob = await toBlob(canvas, 0.68);
    if (!blob) throw new Error('Could not encode image');

    const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  }
}
