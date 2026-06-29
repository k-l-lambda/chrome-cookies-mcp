// Cookie filtering by domain (mirrors chrome.cookies.getAll({domain}) semantics)
// and serialization to Netscape / JSON / header formats (mirrors the
// "Get cookies.txt LOCALLY" extension's cookie_format.mjs).

/**
 * Normalize a host: strip a leading dot, lowercase.
 * @param {string} host
 */
const normHost = (host) => host.replace(/^\./, '').toLowerCase();

/**
 * Domain match per chrome.cookies.getAll: a cookie matches `domain` if the
 * cookie's host equals `domain` OR is a sub-domain of it. The query domain
 * matches the cookie domain and all of its sub-domains.
 * @param {string} cookieDomain e.g. ".example.com" or "www.example.com"
 * @param {string} queryDomain  e.g. "example.com"
 */
export function domainMatches(cookieDomain, queryDomain) {
  const c = normHost(cookieDomain);
  const q = normHost(queryDomain);
  return c === q || c.endsWith('.' + q) || q.endsWith('.' + c);
}

/**
 * Filter a list of CDP cookies to those matching the given domain.
 * @param {Array<object>} cookies
 * @param {string} domain
 * @param {{ name?: string, path?: string }} [opts]
 */
export function filterCookies(cookies, domain, opts = {}) {
  return cookies.filter((ck) => {
    if (domain && !domainMatches(ck.domain || '', domain)) return false;
    if (opts.name && ck.name !== opts.name) return false;
    if (opts.path && ck.path !== opts.path) return false;
    return true;
  });
}

/**
 * Convert CDP cookies to Netscape cookies.txt rows.
 * CDP fields: domain, path, secure, expires (seconds, -1 = session), name, value.
 * @param {Array<object>} cookies
 * @returns {string[][]}
 */
export function toNetscapeRows(cookies) {
  return cookies.map((ck) => {
    const domain = ck.domain || '';
    const includeSubDomain = domain.startsWith('.');
    const expiry =
      ck.expires && ck.expires > 0 ? Math.floor(ck.expires).toString() : '0';
    const arr = [
      domain,
      includeSubDomain,
      ck.path || '/',
      !!ck.secure,
      expiry,
      ck.name,
      ck.value,
    ];
    return arr.map((v) => (typeof v === 'boolean' ? v.toString().toUpperCase() : v));
  });
}

export const formatters = {
  netscape(cookies) {
    const rows = toNetscapeRows(cookies);
    return [
      '# Netscape HTTP Cookie File',
      '# https://curl.haxx.se/rfc/cookie_spec.html',
      '# This is a generated file! Do not edit.',
      '',
      ...rows.map((row) => row.join('\t')),
      '',
    ].join('\n');
  },
  json(cookies) {
    return JSON.stringify(cookies, null, 2);
  },
  header(cookies) {
    return cookies.map(({ name, value }) => `${name}=${value}`).join('; ');
  },
};

/**
 * Serialize cookies in the requested format.
 * @param {Array<object>} cookies
 * @param {'netscape'|'json'|'header'} format
 */
export function serialize(cookies, format) {
  const fn = formatters[format];
  if (!fn) throw new Error(`Unknown format: ${format}`);
  return fn(cookies);
}
