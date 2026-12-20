const UPLOAD_BUDGET = 3_800_000;
const WEB_PHOTO_BUDGET = 1_500_000;
const PHOTO_PASSES = [
  { edge: 1920, quality: 0.84 },
  { edge: 1440, quality: 0.78 },
  { edge: 1080, quality: 0.72 },
  { edge: 800, quality: 0.66 },
];

async function reducePhoto(file: File, budget: number) {
  if (file.size <= budget || !/^image\/(jpeg|png|webp|avif|bmp)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file);

  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return file;

    for (const { edge, quality } of PHOTO_PASSES) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
      if (blob && blob.size <= budget) {
        const name = file.name.replace(/\.[^.]+$/, '') + (blob.type === 'image/webp' ? '.webp' : '.png');
        return new File([blob], name, { type: blob.type });
      }
    }
    return file;
  } finally {
    bitmap.close();
  }
}

export async function preparePlacePhotos(photos: Array<File | string>, otherUploadBytes: number) {
  const files = photos.filter((photo): photo is File => typeof photo !== 'string');
  const bytes = files.reduce((total, file) => total + file.size, otherUploadBytes);
  if (bytes <= UPLOAD_BUDGET && files.every((file) => file.size <= WEB_PHOTO_BUDGET)) return photos;

  const perPhoto = Math.min(
    WEB_PHOTO_BUDGET,
    Math.floor((UPLOAD_BUDGET - otherUploadBytes) / Math.max(files.length, 1)),
  );
  let preparedBytes = otherUploadBytes;
  const prepared: Array<File | string> = [];
  for (const photo of photos) {
    const next = typeof photo === 'string' ? photo : await reducePhoto(photo, perPhoto).catch(() => photo);
    if (typeof next !== 'string') preparedBytes += next.size;
    prepared.push(next);
  }
  if (preparedBytes > UPLOAD_BUDGET) {
    throw new Error('These attachments are too large for one submission. Use smaller files or share the video as a link.');
  }
  return prepared;
}
