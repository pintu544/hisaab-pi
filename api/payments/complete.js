import { configured, method, payment, piRequest, verifiedUser, forward } from '../../lib/pi-api.js';

export default async function handler(req, res) {
  if (!method(req, res, 'POST') || !configured(res)) return;
  const { paymentId, txid } = req.body || {};
  if (typeof paymentId !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(paymentId)) {
    return res.status(400).json({ error: 'A valid paymentId is required' });
  }
  if (typeof txid !== 'string' || !/^[A-Fa-f0-9]{16,128}$/.test(txid)) {
    return res.status(400).json({ error: 'A valid transaction ID is required' });
  }
  try {
    const userUid = await verifiedUser(req);
    if (!userUid) return res.status(401).json({ error: 'A valid Pi access token is required' });
    const existing = await payment(paymentId);
    if (!existing.ok) return res.status(existing.status === 404 ? 404 : 502).json({ error: 'Could not verify payment with Pi' });
    const p = existing.value;
    if (p.identifier !== paymentId || p.user_uid !== userUid || p.direction !== 'user_to_app' || p.status?.cancelled || p.status?.user_cancelled || p.status?.developer_completed || (p.transaction?.txid && p.transaction.txid.toLowerCase() !== txid.toLowerCase())) {
      return res.status(400).json({ error: 'Pi payment does not match this account or transaction' });
    }
    return await forward(res, await piRequest(`/payments/${encodeURIComponent(paymentId)}/complete`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ txid }),
    }));
  } catch {
    return res.status(502).json({ error: 'Could not reach Pi API' });
  }
}
