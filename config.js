/* Darbar configuration — optional.
 *
 * Out of the box, online rooms connect phones directly (peer-to-peer, via the free
 * PeerJS broker). That works on most Wi-Fi and mobile networks.
 *
 * If some family members can't connect (strict mobile networks / office Wi-Fi),
 * you can add EITHER of these free options:
 *
 * 1) A TURN relay (e.g. Metered "Open Relay", free 20 GB/month, or Cloudflare TURN):
 *    turn: [{ urls: 'turn:global.relay.metered.ca:80', username: 'YOUR_USER', credential: 'YOUR_PASS' }]
 *
 * 2) Supabase Realtime (free tier) — routes game messages through Supabase instead of P2P:
 *    supabaseUrl: 'https://YOUR-PROJECT.supabase.co', supabaseKey: 'YOUR-ANON-PUBLIC-KEY'
 *    (Everyone must open the same hosted site so they share this config.)
 */
window.DARBAR_CONFIG = {
  turn: [],
  supabaseUrl: '',
  supabaseKey: '',
};
