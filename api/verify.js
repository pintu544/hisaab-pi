import { bearer, configured, method } from '../lib/pi-api.js';

export default async function handler(req, res) {
  if (!method(req, res, 'POST') || !configured(res)) return;
  const token = bearer(req);
  if (!token || token.length > 4096) return res.status(400).json({ error: 'A valid Bearer access token is required' });
  try {
    const response = await fetch('https://api.minepi.com/v2/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    let payload;
    try { payload = await response.json(); } catch { return res.status(502).json({ error: 'Pi API returned an invalid response' }); }
    return res.status(response.status).json(payload);
  } catch {
    return res.status(502).json({ error: 'Could not reach Pi API' });
  }
}
