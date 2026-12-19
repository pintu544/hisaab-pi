import { configured, method, payment, piRequest, verifiedUser, forward } from '../../lib/pi-api.js';

export default async function handler(req, res) {
  if (!method(req, res, 'POST') || !configured(res)) return;
  const { paymentId, amount, memo, metadata } = req.body || {};
  if (typeof paymentId !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(paymentId)) {
    return res.status(400).json({ error: 'A valid paymentId is required' });
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000 || typeof memo !== 'string' || memo.length < 1 || memo.length > 200 || !metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return res.status(400).json({ error: 'Expected payment details are required' });
  }
  try {
    const userUid = await verifiedUser(req);
    if (!userUid) return res.status(401).json({ error: 'A valid Pi access token is required' });
    const existing = await payment(paymentId);
    if (!existing.ok) return res.status(existing.status === 404 ? 404 : 502).json({ error: 'Could not verify payment with Pi' });
    const p = existing.value;
    const ageMs = Date.now() - Date.parse(p.created_at);
    if (p.identifier !== paymentId || p.user_uid !== userUid || p.direction !== 'user_to_app' || p.amount !== amount || p.memo !== memo || JSON.stringify(p.metadata ?? {}) !== JSON.stringify(metadata) || !Number.isFinite(ageMs) || ageMs < 0 || ageMs > 15 * 60 * 1000 || p.status?.cancelled || p.status?.user_cancelled || p.status?.developer_approved || p.status?.developer_completed || p.transaction) {
      return res.status(400).json({ error: 'Pi payment does not match this pending settlement' });
    }
    return await forward(res, await piRequest(`/payments/${encodeURIComponent(paymentId)}/approve`, { method: 'POST' }));
  } catch {
    return res.status(502).json({ error: 'Could not reach Pi API' });
  }
}
