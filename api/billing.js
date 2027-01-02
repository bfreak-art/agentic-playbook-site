// The Startup Playbook: the £49 a month subscription, through Stripe Checkout.
// GET  /api/billing                      -> {accounts, configured}
// POST /api/billing {do:'checkout'}       -> {url} to Stripe Checkout, or {active:true} if already paying
// POST /api/billing {do:'status', ...}    -> {active, status, sub, cancelAt, ending}
// POST /api/billing {do:'portal', sub}    -> {url} to Stripe's billing portal (cancel, change card, invoices)
// Every POST needs the founder's Supabase sign-in: header "Authorization: Bearer <access token>".
const B = require('./_billing.js');
const hits = new Map();
const send = (res, status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)); };
function limited(key){
  const now = Date.now(), arr = (hits.get(key) || []).filter(t => now - t < 3600e3);
  if (arr.length >= 60) { hits.set(key, arr); return true; }
  arr.push(now); hits.set(key, arr); return false;
}
async function readBody(req){
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = ''; for await (const ch of req) { raw += ch; if (raw.length > 10000) throw new Error('too big'); }
  return raw ? JSON.parse(raw) : {};
}
module.exports = async (req, res) => {
  if (req.method === 'GET') return send(res, 200, {ok:true, accounts:B.accountsOn(), configured:B.billingOn(), addon:!!B.SESSION_PRICE});
  if (req.method !== 'POST') return send(res, 405, {code:'method'});
  if (!B.billingOn()) return send(res, 503, {code:'not_configured', message:'Payments aren’t switched on yet.'});
  let body; try { body = await readBody(req); } catch(e){ return send(res, 400, {code:'bad_request'}); }
  let u = null; try { u = await B.verifyUser(B.bearer(req)); } catch(e){}
  if (!u) return send(res, 401, {code:'signin', message:'Please sign in again.'});
  if (limited(u.id)) return send(res, 429, {code:'rate_limited', message:'Too many requests. Try again later.'});
  const site = B.origin(req);
  try {
    if (body.do === 'status') {
      const v = await B.subStatus(u.id, {session:String(body.session || ''), sub:String(body.sub || '')});
      return send(res, 200, v);
    }
    if (body.do === 'checkout') {
      const L = await B.findSubs(u.id);
      const live = L.find(s => B.ACTIVE.includes(s.status));
      if (live) return send(res, 200, {active:true, status:live.status, sub:live.id});
      const cust = L[0] && (typeof L[0].customer === 'string' ? L[0].customer : L[0].customer && L[0].customer.id);
      const p = {mode:'subscription', 'line_items':[{price:B.PRICE, quantity:1}], client_reference_id:u.id, metadata:{uid:u.id}, subscription_data:{metadata:{uid:u.id}},
        success_url:site + '/app?paid={CHECKOUT_SESSION_ID}', cancel_url:site + '/app?paid=cancel', allow_promotion_codes:'true'};
      if (cust) p.customer = cust; else if (u.email) p.customer_email = u.email;
      if (B.SESSION_PRICE) p.optional_items = [{price:B.SESSION_PRICE, quantity:1}]; // the £50 session, ticked in the same checkout
      const s = await B.stripe('POST', 'checkout/sessions', p);
      return send(res, 200, {url:s.url});
    }
    if (body.do === 'portal') {
      const f = await B.subLookup(u.id, {sub:String(body.sub || '')});
      if (!f.cust) return send(res, 404, {code:'no_customer', message:'No payments found for this account.'});
      const p = await B.stripe('POST', 'billing_portal/sessions', {customer:f.cust, return_url:site + '/app'});
      return send(res, 200, {url:p.url});
    }
    return send(res, 400, {code:'bad_request'});
  } catch(e){
    console.error('billing', e.status, e.detail || e.message);
    return send(res, 502, {code:'upstream', message:'Payments aren’t available right now. Try again soon.'});
  }
};
