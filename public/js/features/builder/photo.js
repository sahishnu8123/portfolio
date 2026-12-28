const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

// Checks the file, then re-encodes it as a small JPEG, which drops EXIF location data.
export async function preparePhoto(file) {
  if (!TYPES.includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP image.');
  if (file.size > MAX_BYTES) throw new Error('Choose an image of 5 MB or less.');
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('That file could not be read as an image.');
  }
  if (image.width < 200 || image.height < 200) throw new Error('Use an image at least 200 × 200 pixels.');
  const scale = Math.min(1, 800 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#1d2632';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}
