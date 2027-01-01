// The Startup Playbook: keeps a tester's work online under their access code, so it follows them to any device.
// Storage: Upstash Redis, added in Vercel > Storage (from the Marketplace) and connected to this project.
// Connecting it sets KV_REST_API_URL and KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN).
// Nothing else is needed. Until it is connected, this answers "not_configured" and the app keeps work in the browser.
// The work is stored under a hash of the code (not the code itself, and not the public hash in the app).
const crypto = require('crypto');
const CODES = require('./_codes.js'); // {hash: last day the code works, 'YYYY-MM-DD' in London time, or '' for no end}
const RURL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const RTOK = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const MAX = 3500000; // characters of saved work per code
const LIMIT = 240;   // saves and loads per code per hour, per server instance
const hits = new Map();

const norm = c => String(c || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const londonToday = () => new Date().toLocaleDateString('en-CA', {timeZone:'Europe/London'});
const send = (res, status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)); };
function limited(key){ const now = Date.now(), a = (hits.get(key) || []).filter(t => now - t < 3600e3); if (a.length >= LIMIT) { hits.set(key, a); return true; } a.push(now); hits.set(key, a); return false; }
async function readBody(req){
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = ''; for await (const ch of req) { raw += ch; if (raw.length > MAX + 20000) throw new Error('too big'); }
  return raw ? JSON.parse(raw) : {};
}
async function redis(cmd){
  const r = await fetch(RURL, {method:'POST', headers:{authorization:'Bearer ' + RTOK, 'content-type':'application/json'}, body:JSON.stringify(cmd)});
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error('redis ' + r.status + ' ' + (d.error || ''));
  return d.result;
}

module.exports = async (req, res) => {
  const configured = !!(RURL && RTOK);
  if (req.method === 'GET') return send(res, 200, {configured});
  if (req.method !== 'POST') return send(res, 405, {code:'method'});
  if (!configured) return send(res, 503, {code:'not_configured'});
  let body; try { body = await readBody(req); } catch (e) { return send(res, 413, {code:'too_big'}); }
  const code = norm(body.code), h = code.length >= 8 ? sha(code) : '';
  if (!h || !Object.prototype.hasOwnProperty.call(CODES, h)) return send(res, 401, {code:'not_granted'});
  if (CODES[h] && londonToday() > CODES[h]) return send(res, 401, {code:'expired'});
  if (limited(h)) return send(res, 429, {code:'rate_limited'});
  const key = 'sp:ws:' + sha('sp-ws|' + code);
  try {
    const raw = await redis(['GET', key]); let cur = null; try { cur = raw ? JSON.parse(raw) : null; } catch (e) {}
    if (body.op === 'get') return send(res, 200, cur ? {at:+cur.at || 0, keys:cur.keys || {}} : {at:0, keys:null});
    if (body.op !== 'put') return send(res, 400, {code:'bad_request'});
    const at = +body.at || 0, base = +body.base || 0, keys = body.keys;
    if (!at || !keys || typeof keys !== 'object' || Array.isArray(keys)) return send(res, 400, {code:'bad_request'});
    const clean = {}; for (const k of Object.keys(keys)) { if (!/^[a-z0-9-]{2,60}$/i.test(k)) continue; const v = keys[k]; if (v === null || typeof v === 'string') clean[k] = v; }
    // another device saved since this one last synced: send its copy back, and the app keeps the newest edit
    if (cur && +cur.at > base && !body.force) return send(res, 409, {code:'newer', at:+cur.at, keys:cur.keys || {}});
    const val = JSON.stringify({at, keys:clean});
    if (val.length > MAX) return send(res, 413, {code:'too_big'});
    await redis(['SET', key, val]);
    return send(res, 200, {ok:true, at});
  } catch (e) { console.error('ws', e && e.message); return send(res, 502, {code:'storage'}); }
};
