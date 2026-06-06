import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { env } from './env.js';

if (env.cloudinary.enabled) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
  });
}

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

/** Upload an in-memory file buffer to Cloudinary, returning the secure URL. */
export async function uploadBuffer(buffer: Buffer, folder = 'fbar'): Promise<string> {
  if (!env.cloudinary.enabled) {
    // Dev fallback: return a data URL so the flow still works without Cloudinary.
    return `data:image/png;base64,${buffer.toString('base64').slice(0, 64)}...`;
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ folder }, (err, result) => {
      if (err || !result) return reject(err);
      resolve(result.secure_url);
    });
    stream.end(buffer);
  });
}

export { cloudinary };
