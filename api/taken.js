import { redis, DAY_RE, kisa } from '../lib/redis.js';

const UC_GUN = 60 * 60 * 72;

// "Bu akşam içildi" bilgisi telefon başına tutulur:
// bir telefonda basılan düğme, başka bir telefonun hatırlatmasını susturmaz.
export default async function handler(req, res) {
  if (req.method === 'POST') {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (!DAY_RE.test(b.day || '')) return res.status(400).json({ ok: false });
    if (b.endpoint) {
      const ad = 'icti:' + b.day;
      if (b.taken === false) await redis.srem(ad, kisa(b.endpoint));
      else { await redis.sadd(ad, kisa(b.endpoint)); await redis.expire(ad, UC_GUN); }
    } else {
      // telefonda açık kalmış eski sürüm adres göndermez, onu da tanı
      await redis.set('taken:' + b.day, '1', { ex: UC_GUN });
    }
    return res.status(200).json({ ok: true });
  }
  if (req.method === 'DELETE') {
    const day = String(req.query.day || '');
    if (!DAY_RE.test(day)) return res.status(400).json({ ok: false });
    await redis.del('taken:' + day);
    return res.status(200).json({ ok: true });
  }
  res.status(405).json({ ok: false });
}
