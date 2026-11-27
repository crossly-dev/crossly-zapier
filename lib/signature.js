'use strict';

const crypto = require('node:crypto');
const { SIGNATURE_TOLERANCE_SECONDS } = require('./constants');

/** Parses `t=<unix>,v1=<hex>` field-wise so a future `v2=` does not break it. */
const parseSignatureHeader = (header) => {
  let t = null;
  let v1 = null;
  for (const part of String(header || '').split(',')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === 't' && /^\d+$/.test(value)) t = Number(value);
    if (key === 'v1') v1 = value;
  }
  return t !== null && v1 ? { t, v1 } : null;
};

/**
 * Verifies `Crossly-Signature` = HMAC-SHA256(secret, `${t}.${rawBody}`) in
 * constant time, rejecting timestamps outside the tolerance window.
 */
const verifySignature = (rawBody, header, secret, nowSeconds = Math.floor(Date.now() / 1000)) => {
  const parsed = parseSignatureHeader(header);
  if (!parsed || !secret) return false;
  if (Math.abs(nowSeconds - parsed.t) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${parsed.t}.${rawBody}`).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(parsed.v1, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

/**
 * Zapier hands raw headers as `Http-Crossly-Signature`; tests and other
 * runtimes may use the bare or lower-cased name. Look up case-insensitively.
 */
const getHeader = (headers, name) => {
  if (!headers) return undefined;
  const wanted = [name.toLowerCase(), `http-${name.toLowerCase()}`];
  for (const [k, v] of Object.entries(headers)) {
    if (wanted.includes(k.toLowerCase())) return Array.isArray(v) ? v[0] : v;
  }
  return undefined;
};

module.exports = { parseSignatureHeader, verifySignature, getHeader };
