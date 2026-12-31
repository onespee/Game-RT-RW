export type GlbTexturePreset = 512 | 1024 | 1536;

export interface GlbCompressResult {
  bytes: Uint8Array;
  originalSize: number;
  finalSize: number;
  savedPercent: number;
  texturesOptimized: number;
  usedOriginal: boolean;
  note: string;
}

export const MAX_GLB_INPUT_BYTES = 50 * 1024 * 1024; // 50 MB raw before compress
export const MAX_GLB_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB after compress

export function isValidGlbHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const totalLen = view.getUint32(8, true);
  return magic === 0x46546c67 && version === 2 && totalLen <= bytes.byteLength + 4 && totalLen >= 12;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function reencodeTextureToWebP(
  rawBytes: Uint8Array,
  mimeType: string,
  maxDim: number
): Promise<{ bytes: Uint8Array; mimeType: string; changed: boolean }> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    return { bytes: rawBytes, mimeType, changed: false };
  }
  const safeCopy = new Uint8Array(rawBytes.byteLength);
  safeCopy.set(rawBytes);
  const blob = new Blob([safeCopy], { type: mimeType || 'image/png' });
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(blob);
    const srcW = bitmap.width;
    const srcH = bitmap.height;
    if (srcW <= 0 || srcH <= 0) {
      return { bytes: rawBytes, mimeType, changed: false };
    }

    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { bytes: rawBytes, mimeType, changed: false };
    }
    ctx.drawImage(bitmap, 0, 0, dstW, dstH);

    const outBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.8);
    });
    if (!outBlob) {
      return { bytes: rawBytes, mimeType, changed: false };
    }
    const outBytes = new Uint8Array(await outBlob.arrayBuffer());
    const actuallySmaller = outBytes.byteLength < rawBytes.byteLength;
    const shrunk = dstW < srcW || dstH < srcH;
    if (actuallySmaller || (shrunk && outBytes.byteLength <= rawBytes.byteLength * 1.05)) {
      return { bytes: outBytes, mimeType: 'image/webp', changed: true };
    }
    return { bytes: rawBytes, mimeType, changed: false };
  } catch {
    return { bytes: rawBytes, mimeType, changed: false };
  } finally {
    bitmap?.close();
  }
}

/**
 * Auto-compress a .glb file directly in the browser before upload:
 * - Cleans unused nodes/duplicate data (dedup + prune)
 * - Resizes & converts embedded PNG/JPG textures to WebP
 * - Applies safe vertex quantization when supported
 * - Always keeps the smaller valid GLB (original vs compressed)
 */
export async function compressGlbFile(
  file: File,
  maxTextureSize: GlbTexturePreset = 1024,
  onProgress?: (msg: string) => void
): Promise<GlbCompressResult> {
  if (file.size === 0) {
    throw new Error('File .glb kosong.');
  }
  if (file.size > MAX_GLB_INPUT_BYTES) {
    throw new Error('Ukuran file awal maksimal 50 MB.');
  }

  onProgress?.('Sek loading, woles... Membaca file .glb');
  const originalBytes = new Uint8Array(await file.arrayBuffer());
  if (!isValidGlbHeader(originalBytes)) {
    throw new Error('File bukan format GLB (glTF 2.0 binary) yang valid.');
  }

  const originalSize = originalBytes.byteLength;

  try {
    onProgress?.('Sek loading, woles... Mengoptimalkan tekstur & geometri');
    const [{ WebIO }, { KHRONOS_EXTENSIONS }, { dedup, prune, quantize }] = await Promise.all([
      import('@gltf-transform/core'),
      import('@gltf-transform/extensions'),
      import('@gltf-transform/functions'),
    ]);

    const io = new WebIO().registerExtensions(KHRONOS_EXTENSIONS);
    const doc = await io.readBinary(originalBytes);

    // 1. Clean duplicates & unused resources
    try {
      await doc.transform(dedup(), prune());
    } catch {
      // Non-fatal: continue with texture compression
    }

    // 2. Resize & convert embedded textures to WebP
    const textures = doc.getRoot().listTextures();
    let texturesOptimized = 0;
    for (let i = 0; i < textures.length; i++) {
      const tex = textures[i];
      const img = tex.getImage();
      const mime = tex.getMimeType() || 'image/png';
      if (!img || img.byteLength === 0) continue;
      if (mime === 'image/ktx2') continue;
      onProgress?.(`Sek loading, woles... Kompres tekstur ${i + 1}/${textures.length}`);
      const res = await reencodeTextureToWebP(img, mime, maxTextureSize);
      if (res.changed) {
        tex.setImage(res.bytes);
        tex.setMimeType(res.mimeType);
        texturesOptimized += 1;
      }
    }

    // 3. Apply safe geometry quantization to shrink vertex buffers
    try {
      onProgress?.('Sek loading, woles... Merapikan & mengompres mesh 3D');
      await doc.transform(quantize());
    } catch {
      // Some models with custom attributes/skinning skip quantization safely
    }

    const compressedBytes = await io.writeBinary(doc);
    if (compressedBytes.byteLength > 0 && compressedBytes.byteLength < originalSize) {
      const savedPercent = Math.max(
        1,
        Math.round(((originalSize - compressedBytes.byteLength) / originalSize) * 100)
      );
      return {
        bytes: compressedBytes,
        originalSize,
        finalSize: compressedBytes.byteLength,
        savedPercent,
        texturesOptimized,
        usedOriginal: false,
        note: `Berhasil dikompres ${formatFileSize(originalSize)} → ${formatFileSize(compressedBytes.byteLength)} (hemat ${savedPercent}%${texturesOptimized > 0 ? `, ${texturesOptimized} tekstur ke WebP` : ''}).`,
      };
    }

    return {
      bytes: originalBytes,
      originalSize,
      finalSize: originalSize,
      savedPercent: 0,
      texturesOptimized: 0,
      usedOriginal: true,
      note: `File sudah optimal (${formatFileSize(originalSize)}), langsung dipakai tanpa perubahan.`,
    };
  } catch (err) {
    // Gracefully fall back for already Draco/Meshopt-compressed GLBs
    const msg = err instanceof Error ? err.message : '';
    const isPrecompressed = /draco|meshopt|extension/i.test(msg);
    if (originalSize <= MAX_GLB_UPLOAD_BYTES) {
      return {
        bytes: originalBytes,
        originalSize,
        finalSize: originalSize,
        savedPercent: 0,
        texturesOptimized: 0,
        usedOriginal: true,
        note: isPrecompressed
          ? `File sudah terkompres (Draco/Meshopt · ${formatFileSize(originalSize)}), langsung diunggah.`
          : `Kompresi dilewati, file asli dipakai (${formatFileSize(originalSize)}).`,
      };
    }
    throw new Error(
      isPrecompressed
        ? 'File Draco/Meshopt ini melebihi batas 15 MB. Kompres teksturnya dulu di Blender/glTF-Transform lalu coba lagi.'
        : 'Gagal mengompres file .glb dan ukuran aslinya melebihi 15 MB.'
    );
  }
}
