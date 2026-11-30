'use strict';

const ACRONYMS = { id: 'ID', ids: 'IDs', url: 'URL', urls: 'URLs', sku: 'SKU', msrp: 'MSRP' };

/** `platformOrderId` → `Platform Order ID`. */
const humanize = (key) =>
  String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((w) => ACRONYMS[w.toLowerCase()] || w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** The Zapier output-field type for a sample value, or undefined to leave it untyped. */
const typeOf = (value) => {
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  if (typeof value === 'string') return ISO_DATETIME.test(value) ? 'datetime' : 'string';
  return undefined;
};

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Output fields for a sample object, typed from the sample values. Nested objects use Zapier's
 * `parent__child` keys and arrays of objects use `parent[]child`, matching how Zapier flattens them.
 */
const outputFieldsFromSample = (sample, prefix = '', labelPrefix = '') => {
  const fields = [];
  for (const [key, value] of Object.entries(sample || {})) {
    const label = labelPrefix ? `${labelPrefix} ${humanize(key)}` : humanize(key);
    if (isPlainObject(value)) {
      fields.push(...outputFieldsFromSample(value, `${prefix}${key}__`, label));
    } else if (Array.isArray(value)) {
      const first = value.find((v) => v !== null && v !== undefined);
      if (isPlainObject(first)) {
        for (const [sub, subValue] of Object.entries(first)) {
          const field = { key: `${prefix}${key}[]${sub}`, label: `${label} ${humanize(sub)}` };
          const type = typeOf(subValue);
          if (type) field.type = type;
          fields.push(field);
        }
      } else {
        const field = { key: `${prefix}${key}`, label, list: true };
        const type = typeOf(first);
        if (type) field.type = type;
        fields.push(field);
      }
    } else {
      const field = { key: `${prefix}${key}`, label };
      const type = typeOf(value);
      if (type) field.type = type;
      fields.push(field);
    }
  }
  return fields;
};

module.exports = { humanize, outputFieldsFromSample };
