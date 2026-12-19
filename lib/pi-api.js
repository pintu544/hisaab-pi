const PI_BASE = 'https://api.minepi.com/v2';

export function method(req, res, expected) {
  if (req.method !== expected) {
    res.setHeader('Allow', expected);
    res.status(405).json({ error: 'Method not allowed' });
    return false;
  }
  return true;
}

export function configured(res) {
  if (process.env.PI_API_KEY) return true;
  res.status(501).json({ demo: true, error: 'PI_API_KEY not configured' });
  return false;
}

export async function piRequest(path, options = {}) {
  return fetch(`${PI_BASE}${path}`, {
    ...options,
    headers: { Authorization: `Key ${process.env.PI_API_KEY}`, ...(options.headers || {}) },
  });
}

export function bearer(req) {
  const value = req.headers.authorization;
  if (typeof value !== 'string' || !/^Bearer\s+\S+$/i.test(value)) return null;
  return value.replace(/^Bearer\s+/i, '');
}

export async function forward(res, response) {
  let payload;
  try { payload = await response.json(); }
  catch { payload = { error: 'Pi API returned an invalid response' }; }
  return res.status(response.status).json(payload);
}

export async function verifiedUser(req) {
  const token = bearer(req);
  if (!token || token.length > 4096) return null;
  const response = await fetch(`${PI_BASE}/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) return null;
  const user = await response.json();
  return typeof user.uid === 'string' && user.uid ? user.uid : null;
}

export async function payment(paymentId) {
  const response = await piRequest(`/payments/${encodeURIComponent(paymentId)}`);
  if (!response.ok) return { ok: false, status: response.status };
  try { return { ok: true, value: await response.json() }; }
  catch { return { ok: false, status: 502 }; }
}
