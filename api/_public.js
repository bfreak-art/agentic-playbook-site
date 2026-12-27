// Public settings for accounts and payments. Everything here is safe to publish.
// The one secret, the Stripe key, lives only in Vercel > Settings > Environment Variables as STRIPE_SECRET_KEY.
module.exports = {
  SUPABASE_URL: '',      // Supabase > Project settings > Data API: the project URL, e.g. https://abcd1234.supabase.co
  SUPABASE_KEY: '',      // Supabase > Project settings > API keys: the publishable key (sb_publishable_...)
  STRIPE_PRICE_ID: '',   // Stripe > Product catalogue > Startup Playbook > the £20 a month price (price_...)
  SITE: 'https://www.agenticplaybook.app'
};
