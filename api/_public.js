// Public settings for accounts and payments. Everything here is safe to publish.
// The one secret, the Stripe key, lives only in Vercel > Settings > Environment Variables as STRIPE_SECRET_KEY.
module.exports = {
  SUPABASE_URL: '',      // Supabase > Project settings > Data API: the project URL, e.g. https://abcd1234.supabase.co
  SUPABASE_KEY: '',      // Supabase > Project settings > API keys: the publishable key (sb_publishable_...)
  STRIPE_PRICE_ID: '',   // Stripe > Product catalogue > Startup Playbook > the £20 a month price (price_...)
  SESSION_PRICE_ID: 'price_1UrKnpGfMBxkEAiT74AzE6Tq',  // Stripe > Product catalogue > 1:1 implementation session > the £50 one-off price (price_...). Offered as an optional add-on at checkout.
  SITE: 'https://www.agenticplaybook.app'
};
