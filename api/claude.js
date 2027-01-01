// The Startup Playbook: a small server that lets the app ask Claude on Vercel.
// Needs the environment variable ANTHROPIC_API_KEY (set it in Vercel > Settings > Environment Variables).
// Optional: CLAUDE_MODEL (default claude-sonnet-5-5), CLAUDE_MODEL_QUICK (default claude-haiku-5-5),
// HOURLY_LIMIT (requests per access code per hour, default 40).
// Access: a tester's access code, or a paying subscriber's Supabase sign-in (see _billing.js).
const crypto = require('crypto');
const CODES = require('./_codes.js'); // {hash: last day the code works, 'YYYY-MM-DD' in London time, or '' for no end}
const londonToday = () => new Date().toLocaleDateString('en-CA', {timeZone:'Europe/London'});
function codeState(h){ if (!Object.prototype.hasOwnProperty.call(CODES, h)) return ''; const e = CODES[h]; return !e || londonToday() <= e ? 'ok' : 'expired'; }
const B = require('./_billing.js');

const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const FALLBACK = 'claude-sonnet-5-5'; // used if the model named in CLAUDE_MODEL doesn't exist
const MODEL_QUICK = process.env.CLAUDE_MODEL_QUICK || 'claude-haiku-5-5';
const LIMIT = +process.env.HOURLY_LIMIT || 40;
const MAX_PROMPT = 40000;
const hits = new Map(); // best effort, per server instance

const norm = c => String(c || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const send = (res, status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)); };

function limited(key){
  const now = Date.now(), arr = (hits.get(key) || []).filter(t => now - t < 3600e3);
  if (arr.length >= LIMIT) { hits.set(key, arr); return true; }
  arr.push(now); hits.set(key, arr); return false;
}
async function readBody(req){
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = ''; for await (const ch of req) { raw += ch; if (raw.length > 200000) throw new Error('too big'); }
  return raw ? JSON.parse(raw) : {};
}
function toMessages(input){
  if (typeof input === 'string') return [{role:'user', content:input.slice(0, MAX_PROMPT)}];
  if (!Array.isArray(input) || !input.length) return null;
  const m = input.filter(x => x && (x.role === 'user' || x.role === 'assistant') && typeof x.content === 'string').slice(-12).map(x => ({role:x.role, content:x.content.slice(0, MAX_PROMPT)}));
  return m.length && m[m.length - 1].role === 'user' ? m : null;
}
function parseJSON(text){
  const s = String(text || '').replace(/```(?:json)?/g, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no json');
  return JSON.parse(s.slice(a, b + 1));
}

module.exports = async (req, res) => {
  const configured = !!process.env.ANTHROPIC_API_KEY;
  if (req.method === 'GET') return send(res, 200, {ok:true, configured, webSearch:configured});
  if (req.method !== 'POST') return send(res, 405, {code:'method'});
  if (!configured) return send(res, 503, {code:'not_configured', message:'Claude is not set up on this site yet.'});
  let body; try { body = await readBody(req); } catch (e) { return send(res, 400, {code:'bad_request'}); }
  const code = norm(body.code);
  const cs = code.length >= 8 ? codeState(sha(code)) : '';
  let who = cs === 'ok' ? sha(code) : '';
  if (!who && B.billingOn()) {
    try { const u = await B.verifyUser(B.bearer(req)); if (u) { const v = await B.subActiveCached(u.id, {sub:String(body.sub || '')}); if (v && v.active) who = 'u:' + u.id; } }
    catch(e){ console.error('claude access', e.status, e.message); }
  }
  if (!who && cs === 'expired') return send(res, 401, {code:'expired', message:'Your free month has ended.'});
  if (!who) return send(res, 401, {code:'not_granted', message:'A valid access code or subscription is needed.'});
  if (limited(who)) return send(res, 429, {code:'rate_limited', message:'Too many requests. Try again later.'});
  const messages = toMessages(body.input);
  if (!messages) return send(res, 400, {code:'bad_request'});
  const web = !!body.webSearch;
  const req0 = {model:body.tier === 'quick' ? MODEL_QUICK : MODEL, max_tokens:web ? 6000 : 5000, messages};
  if (web) req0.tools = [{type:'web_search_20250305', name:'web_search', max_uses:3}];
  try {
    let msgs = messages, text = '', sources = [];
    for (let turn = 0; turn < 3; turn++) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {method:'POST', headers:{'x-api-key':process.env.ANTHROPIC_API_KEY, 'anthropic-version':'2023-06-01', 'content-type':'application/json'}, body:JSON.stringify(Object.assign({}, req0, {messages:msgs}))});
      const d = await r.json();
      if (!r.ok && r.status === 404 && req0.model !== FALLBACK) { console.error('anthropic model not found', req0.model); req0.model = FALLBACK; turn--; continue; }
      if (!r.ok) { const busy = r.status === 429 || r.status === 529; console.error('anthropic', r.status, d && d.error); return send(res, busy ? 429 : 502, {code:busy ? 'rate_limited' : 'upstream', message:'Claude could not answer right now.'}); }
      (d.content || []).forEach(b => {
        if (b.type === 'text') text += b.text;
        if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) b.content.forEach(x => { if (x && x.url) sources.push({url:x.url, title:x.title || ''}); });
      });
      if (d.stop_reason !== 'pause_turn') break;
      msgs = msgs.concat([{role:'assistant', content:d.content}]);
    }
    sources = sources.filter((s, i, a) => /^https:\/\//.test(s.url) && a.findIndex(y => y.url === s.url) === i).slice(0, 8);
    if (body.json) { try { return send(res, 200, {value:parseJSON(text), sources}); } catch (e) { return send(res, 502, {code:'bad_json', message:'Claude replied in an unexpected format.', text:text.slice(0, 2000)}); } }
    return send(res, 200, {text, sources});
  } catch (e) {
    console.error('claude proxy', e);
    return send(res, 502, {code:'upstream', message:'Claude could not answer right now.'});
  }
};
