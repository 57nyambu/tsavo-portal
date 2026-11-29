import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';

export type FileKind = 'image' | 'pdf';

export interface SniffResult {
  kind: FileKind;
  mime: string;
  ext: string;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Detects the real file type from its leading bytes ("magic numbers").
 * The browser-supplied MIME type and file name are never trusted.
 */
export function sniffBuffer(bytes: Buffer): SniffResult | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { kind: 'image', mime: 'image/jpeg', ext: 'jpg' };
  }
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { kind: 'image', mime: 'image/png', ext: 'png' };
  }
  if (bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') {
    return { kind: 'image', mime: 'image/webp', ext: 'webp' };
  }
  const pdfAt = bytes.indexOf('%PDF-', 0, 'latin1');
  if (pdfAt !== -1 && pdfAt < 1024) {
    return { kind: 'pdf', mime: 'application/pdf', ext: 'pdf' };
  }
  return null;
}

export async function sniffFile(filePath: string): Promise<SniffResult | null> {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(1024);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return sniffBuffer(buffer.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

/** JPEG markers that carry metadata we never want to keep (camera, device, GPS location, comments). */
const STRIPPED_JPEG_MARKERS = new Set([
  0xe1, // APP1: EXIF (incl. GPS) and XMP
  0xed, // APP13: Photoshop / IPTC
  0xfe, // COM: free-text comment
]);

/**
 * Removes EXIF/XMP/IPTC/comment segments from a JPEG while leaving the image data untouched.
 * Returns the input unchanged if the file does not parse as a well-formed JPEG.
 */
export function stripJpegMetadata(input: Buffer): { output: Buffer; removedSegments: number } {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) return { output: input, removedSegments: 0 };

  const parts: Buffer[] = [input.subarray(0, 2)];
  let removedSegments = 0;
  let offset = 2;

  while (offset < input.length) {
    if (input[offset] !== 0xff) return { output: input, removedSegments: 0 };
    const marker = input[offset + 1];
    if (marker === undefined) return { output: input, removedSegments: 0 };

    if (marker === 0xff) {
      // Fill byte before a marker.
      offset += 1;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) {
      // Start of scan (compressed image data follows) or end of image: keep everything from here.
      parts.push(input.subarray(offset));
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      parts.push(input.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    if (offset + 4 > input.length) return { output: input, removedSegments: 0 };
    const segmentLength = input.readUInt16BE(offset + 2);
    const segmentEnd = offset + 2 + segmentLength;
    if (segmentLength < 2 || segmentEnd > input.length) return { output: input, removedSegments: 0 };

    if (STRIPPED_JPEG_MARKERS.has(marker)) {
      removedSegments += 1;
    } else {
      parts.push(input.subarray(offset, segmentEnd));
    }
    offset = segmentEnd;
  }

  return removedSegments ? { output: Buffer.concat(parts), removedSegments } : { output: input, removedSegments: 0 };
}

export function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(filePath)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}
