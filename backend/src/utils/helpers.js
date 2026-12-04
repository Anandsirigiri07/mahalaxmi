let vercelMetric = null;
try {
  ({ metric: vercelMetric } = require('@vercel/functions'));
} catch (_) {
  vercelMetric = null;
}

/**
 * Parse positive integer route/query identifiers cleanly so invalid strings
 * return 404/400 instead of triggering SQL integer cast errors.
 */
function parsePositiveInt(value) {
  const str = String(value ?? '').trim();
  if (!/^\d+$/.test(str)) return null;
  const parsed = parseInt(str, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Keep Vercel Custom Metric tag values bounded and free of PII.
 */
function sanitizeMetricTag(value, fallback = 'unknown') {
  const cleaned = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .slice(0, 48);
  return cleaned || fallback;
}

/**
 * Emit a Vercel custom metric safely (no-op outside Vercel Functions runtime).
 */
function recordMetric(name, value = 1, tags = {}) {
  if (typeof vercelMetric !== 'function') return;
  try {
    const numValue = Number(value);
    if (!Number.isFinite(numValue)) return;
    const cleanTags = {};
    for (const [k, v] of Object.entries(tags || {})) {
      if (v !== undefined && v !== null) {
        cleanTags[String(k)] = sanitizeMetricTag(v);
      }
    }
    vercelMetric(name, numValue, cleanTags);
  } catch (_) {
    // Non-blocking telemetry
  }
}

module.exports = {
  parsePositiveInt,
  sanitizeMetricTag,
  recordMetric
};
