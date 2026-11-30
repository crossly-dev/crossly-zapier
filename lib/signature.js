'use strict';

const crypto = require('node:crypto');
const { SIGNATURE_TOLERANCE_SECONDS } = require('./constants');

/**
 * Parses `t=<unix>,v1=<hex>[,v1=<hex>...]` field-wise so a future `v2=` does not
 * break it. Every well-formed `v1` is kept: during a secret rotation Crossly
 * sends `v1=<previous>,v1=<current>`. Returns `{ t, v1: [hex...] }` or null.
 */
const parseSignatureHeader = (header) => {
  let t = null;
  const v1 = [];
  for (const part of String(header || '').split(',')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === 't' && /^\d+$/.test(value)) t = Number(value);
    if (key === 'v1' && /^[0-9a-f]{64}$/i.test(value)) v1.push(value.toLowerCase());
  }
  return t !== null && v1.length ? { t, v1 } : null;
};

/**
 * Verifies `Crossly-Signature` = HMAC-SHA256(secret, `${t}.${rawBody}`) in
 * constant time against any of its `v1` values, rejecting timestamps outside
 * the tolerance window.
 */
const verifySignature = (rawBody, header, secret, nowSeconds = Math.floor(Date.now() / 1000)) => {
  const parsed = parseSignatureHeader(header);
  if (!parsed || !secret) return false;
  if (Math.abs(nowSeconds - parsed.t) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${parsed.t}.${rawBody}`).digest();
  return parsed.v1.some((hex) => {
    const received = Buffer.from(hex, 'hex');
    return received.length === expected.length && crypto.timingSafeEqual(received, expected);
  });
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
