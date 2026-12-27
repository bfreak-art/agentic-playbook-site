// Shared by api/billing.js and api/claude.js: who is signed in (Supabase) and whether they pay (Stripe).
// Needs STRIPE_SECRET_KEY in Vercel (a restricted key is best). The public values are in _public.js.
const P = require('./_public.js');
const SB_URL = String(process.env.SUPABASE_URL || P.SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_KEY || P.SUPABASE_KEY || '';
const PRICE = process.env.STRIPE_PRICE_ID || P.STRIPE_PRICE_ID || '';
const SESSION_PRICE = process.env.SESSION_PRICE_ID || P.SESSION_PRICE_ID || '';
const SK = () => process.env.STRIPE_SECRET_KEY || '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIVE = ['active', 'trialing', 'past_due'];
const users = new Map(), subs = new Map(); // best effort, per server instance

const accountsOn = () => !!(SB_URL && SB_KEY);
const billingOn = () => accountsOn() && !!(SK() && PRICE);

function bearer(req){
  const h = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  const m = /^Bearer\s+([A-Za-z0-9._~+\/=-]{20,4096})$/.exec(h);
  return m ? m[1] : '';
}
async function verifyUser(token){
  if (!token || !accountsOn()) return null;
  const c = users.get(token); if (c && Date.now() - c.at < 300e3) return c.u;
  const r = await fetch(SB_URL + '/auth/v1/user', {headers:{apikey:SB_KEY, authorization:'Bearer ' + token}});
  if (!r.ok) return null;
  const d = await r.json().catch(() => null);
  if (!d || !UUID.test(d.id || '')) return null;
  const u = {id:d.id, email:String(d.email || '')};
  if (users.size > 500) users.clear();
  users.set(token, {u, at:Date.now()});
  return u;
}
function form(o, pre, out){
  out = out || [];
  Object.keys(o).forEach(k => {
    const v = o[k], key = pre ? pre + '[' + k + ']' : k;
    if (v == null || v === '') return;
    if (typeof v === 'object') form(v, key, out); else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  });
  return out.join('&');
}
async function stripe(method, path, params){
  const q = params ? form(params) : '';
  const url = 'https://api.stripe.com/v1/' + path + (method === 'GET' && q ? '?' + q : '');
  const r = await fetch(url, {method, headers:{authorization:'Bearer ' + SK(), 'content-type':'application/x-www-form-urlencoded'}, body:method === 'GET' ? undefined : q});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('stripe ' + r.status); e.status = r.status; e.detail = d && d.error && d.error.message; throw e; }
  return d;
}
const custOf = s => typeof s.customer === 'string' ? s.customer : (s.customer && s.customer.id) || '';
const view = s => ({active:ACTIVE.includes(s.status), status:s.status, sub:s.id, cancelAt:s.cancel_at || null, ending:!!s.cancel_at_period_end});
async function findSubs(uid){
  if (!UUID.test(uid)) return [];
  const d = await stripe('GET', 'subscriptions/search', {query:"metadata['uid']:'" + uid + "'", limit:20});
  return (d.data || []).filter(s => s.metadata && s.metadata.uid === uid).sort((a, b) => (b.created || 0) - (a.created || 0));
}
// hint.session: the Checkout Session the browser came back with (read straight away; search can lag a minute)
// hint.sub: the subscription this browser saw before
async function subLookup(uid, hint){
  hint = hint || {};
  if (hint.session && /^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(hint.session)) {
    try {
      const s = await stripe('GET', 'checkout/sessions/' + hint.session, {expand:['subscription', 'line_items']});
      const mine = s.client_reference_id === uid || (s.metadata && s.metadata.uid === uid);
      const addon = !!(SESSION_PRICE && s.line_items && (s.line_items.data || []).some(li => li.price && li.price.id === SESSION_PRICE));
      if (mine && s.subscription && typeof s.subscription === 'object') return {sub:s.subscription, cust:custOf(s.subscription), addon};
    } catch(e){ if (e.status !== 404) throw e; }
  }
  if (hint.sub && /^sub_[A-Za-z0-9]{6,100}$/.test(hint.sub)) {
    try { const s = await stripe('GET', 'subscriptions/' + hint.sub); if (s.metadata && s.metadata.uid === uid && ACTIVE.includes(s.status)) return {sub:s, cust:custOf(s)}; }
    catch(e){ if (e.status !== 404) throw e; }
  }
  const L = await findSubs(uid);
  const best = L.find(s => ACTIVE.includes(s.status)) || L[0];
  return best ? {sub:best, cust:custOf(best)} : {sub:null, cust:''};
}
async function subStatus(uid, hint){
  const f = await subLookup(uid, hint);
  const v = f.sub ? view(f.sub) : {active:false, status:'none'};
  if (f.addon) v.addon = true;
  if (subs.size > 1000) subs.clear();
  subs.set(uid, {v, at:Date.now()});
  return v;
}
async function subActiveCached(uid, hint){
  const c = subs.get(uid); if (c && Date.now() - c.at < 600e3) return c.v;
  return subStatus(uid, hint);
}
function origin(req){
  const h = String((req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '').toLowerCase();
  if (/^(www\.)?agenticplaybook\.app$/.test(h) || /^agentic-playbook-site[a-z0-9-]*\.vercel\.app$/.test(h)) return 'https://' + h;
  return P.SITE;
}
module.exports = {accountsOn, billingOn, bearer, verifyUser, stripe, findSubs, subLookup, subStatus, subActiveCached, origin, ACTIVE, PRICE, SESSION_PRICE, UUID, _reset(){ users.clear(); subs.clear(); }};
