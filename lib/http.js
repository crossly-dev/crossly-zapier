'use strict';

const crypto = require('node:crypto');
const { API_BASE } = require('./constants');

const url = (path) => `${API_BASE}${path}`;

/** Adds the PAT as a bearer token to every request. */
const addAuthHeader = (request, z, bundle) => {
  const token = bundle.authData && bundle.authData.apiKey;
  if (token) {
    request.headers = request.headers || {};
    request.headers.Authorization = `Bearer ${String(token).trim()}`;
  }
  request.headers = request.headers || {};
  request.headers.Accept = 'application/json';
  return request;
};

/**
 * Turns Crossly's error envelope `{ error: { code, message }, correlationId }`
 * into Zapier errors. 429 becomes a ThrottledError honouring Retry-After, so
 * Zapier backs off instead of failing the Zap.
 */
const handleErrors = (response, z) => {
  if (response.status < 400) return response;
  const skip = response.skipThrowForStatus || (response.request && response.request.skipThrowForStatus);
  // Callers that opted out (e.g. a 404 that means "not found") handle it themselves; 429 is always throttled.
  if (skip && response.status !== 429) return response;

  let code = `http_${response.status}`;
  let message = `Crossly API returned HTTP ${response.status}`;
  let correlationId;
  try {
    const body = response.data !== undefined ? response.data : JSON.parse(response.content);
    if (body && body.error) {
      code = body.error.code || code;
      message = body.error.message || message;
    }
    correlationId = body && body.correlationId;
  } catch (e) {
    // non-JSON error body: keep the generic message
  }
  const full = correlationId ? `${message} (correlationId ${correlationId})` : message;

  // zapier-platform-core already throws ThrottledError(Retry-After) for 429 before custom
  // middleware runs; this branch is a fallback for cores that do not.
  if (response.status === 429) {
    const retryAfter = Number(response.getHeader ? response.getHeader('retry-after') : undefined);
    throw new z.errors.ThrottledError(full, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60);
  }
  if (response.status === 401) {
    throw new z.errors.Error(`${full}. Check your Crossly personal access token.`, 'AuthenticationError', 401);
  }
  throw new z.errors.Error(full, code, response.status);
};

/** Removes undefined / null / '' values so PATCH bodies stay sparse. */
const compact = (obj) => {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  return out;
};

const toNumber = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));

const idempotencyKey = () => crypto.randomUUID();

/** Lists answer `{ data, pagination }`; offers answer `{ offers }`. */
const listOf = (body, key = 'data') => (body && Array.isArray(body[key]) ? body[key] : []);

module.exports = { url, addAuthHeader, handleErrors, compact, toNumber, idempotencyKey, listOf };
