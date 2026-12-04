const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { put, del } = require('@vercel/blob');

const localUploadDir = path.resolve(__dirname, '../../uploads');
const tmpUploadDir = path.join(os.tmpdir(), 'mahalaxmi-uploads');
const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.svg'];

function isBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN && process.env.BLOB_READ_WRITE_TOKEN.trim());
}

function buildSafeFilename(originalName) {
  const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
  const rawExt = path.extname(originalName || '').toLowerCase();
  const ext = ALLOWED_EXTS.includes(rawExt) ? rawExt : '.jpg';
  return 'mn-' + uniqueSuffix + ext;
}

function resolveUploadDir() {
  if (process.env.VERCEL) {
    if (!fs.existsSync(tmpUploadDir)) {
      fs.mkdirSync(tmpUploadDir, { recursive: true });
    }
    return tmpUploadDir;
  }

  try {
    if (!fs.existsSync(localUploadDir)) {
      fs.mkdirSync(localUploadDir, { recursive: true });
    }
    fs.accessSync(localUploadDir, fs.constants.W_OK);
    return localUploadDir;
  } catch (err) {
    if (!fs.existsSync(tmpUploadDir)) {
      fs.mkdirSync(tmpUploadDir, { recursive: true });
    }
    return tmpUploadDir;
  }
}

const uploadDir = resolveUploadDir();

const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, resolveUploadDir());
  },
  filename: (req, file, cb) => {
    cb(null, buildSafeFilename(file.originalname));
  }
});

const memoryStorage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Invalid image file format. Only JPEG, PNG, WEBP, and SVG are supported.');
    err.status = 400;
    cb(err, false);
  }
};

const upload = multer({
  storage: {
    _handleFile(req, file, cb) {
      const activeStorage = isBlobConfigured() ? memoryStorage : diskStorage;
      activeStorage._handleFile(req, file, cb);
    },
    _removeFile(req, file, cb) {
      const activeStorage = isBlobConfigured() ? memoryStorage : diskStorage;
      activeStorage._removeFile(req, file, cb);
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit (browser-image-compression handles client side < 200KB)
  },
  fileFilter
});

/**
 * Persist an uploaded multer file either to Vercel Blob (when configured)
 * or to local/tmp static disk storage, returning its public URL.
 */
async function persistUploadedFile(file, folder = 'uploads') {
  if (!file) return null;
  const filename = file.filename || buildSafeFilename(file.originalname);

  if (isBlobConfigured() && file.buffer) {
    const safeFolder = String(folder || 'uploads').replace(/[^a-z0-9/_-]/gi, '');
    const blob = await put(`${safeFolder}/${filename}`, file.buffer, {
      access: 'public',
      contentType: file.mimetype || 'application/octet-stream',
      addRandomSuffix: false
    });
    return blob.url;
  }

  if (file.filename) {
    return `/uploads/${file.filename}`;
  }

  if (file.buffer) {
    const targetDir = resolveUploadDir();
    fs.writeFileSync(path.join(targetDir, filename), file.buffer);
    return `/uploads/${filename}`;
  }

  return null;
}

/**
 * Remove an uploaded asset from Vercel Blob or disk (skipping bundled defaults).
 */
async function deleteUploadedFile(url) {
  if (!url || typeof url !== 'string') return;
  try {
    if (isBlobConfigured() && url.includes('.blob.vercel-storage.com')) {
      await del(url);
      return;
    }
    if (url.startsWith('/uploads/') && !url.endsWith('default-upi-qr.svg')) {
      const filename = path.basename(url);
      for (const dir of [tmpUploadDir, localUploadDir]) {
        const candidate = path.join(dir, filename);
        if (fs.existsSync(candidate)) {
          fs.unlinkSync(candidate);
        }
      }
    }
  } catch (err) {
    console.warn('Upload cleanup notice:', err.message);
  }
}

module.exports = upload;
module.exports.uploadDir = uploadDir;
module.exports.localUploadDir = localUploadDir;
module.exports.tmpUploadDir = tmpUploadDir;
module.exports.isBlobConfigured = isBlobConfigured;
module.exports.persistUploadedFile = persistUploadedFile;
module.exports.deleteUploadedFile = deleteUploadedFile;
