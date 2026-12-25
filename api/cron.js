import webpush from 'web-push';
import { redis, istanbulDay, istanbulTime, getVapid, telefonlar, kisa } from '../lib/redis.js';

// 22:00 bildirimi: her akşam sıradaki söz, bir ay tekrar etmez
const MAIN = [
  'Miyav! Vitamin saati geldi 🌼',
  'Kedi uyandı, vitamininizi bekliyor 🐾',
  'Saat 22:00. Tomurcuk açmak için sizi bekliyor 🌼',
  'Mırr… Vitamin zamanı, Yasemin Hanım 💛',
  'Şişeyi itmeden gelseniz iyi olur 🐾',
  'Su hazır, şişe hazır, ben hazırım.',
  'Nöbet bende, vitamin sizde 🐾',
  'Esnedim, gerindim, saati söylüyorum: 22:00.',
  'Pencerede bir tomurcuk var. Açsın mı? 🌼',
  'Lambayı yaktım, sizi bekliyorum.',
  'Vapur geçti, saat geldi.',
  'Bu akşamın notunu yazdım. Okumak için önce vitamin 🌼',
  'Saksıya dokunmadım. Şişeye de. Henüz.',
  'Bir çiçeklik işiniz var, sonra uyku 🌼',
  'Uyanıktım zaten. Vitamin saati 🐾',
  'Ay çıktı, ben kalktım, sıra vitaminde.',
  'Miyav. Kısa bir miyav ama önemli.',
  'Kuyruğumla saati gösteriyorum: 22:00 🐾',
  'Tomurcuk sabırsızlanıyor. Ben sakinim. Biraz.',
  'Görevim sizi çağırmaktı. Çağırdım 🌼',
  'Siz vitamininizi alın, ben de rahat uyuyayım.',
  'Su bardağına bakıyorum. Yalnızca bakıyorum 🐾',
  'Pencereye gelin, bir çiçek daha açacak 🌼',
  'Saat onu ben haber veriyorum. Zil bende.',
  'Denizliğe çıktım, sizi bekliyorum 🐾',
  'Bir vitamin, bir yudum su, bir çiçek 🌼',
  'Hatırlatmak benden, içmek sizden.',
  'Kulaklarım dikildi: vitamin saati 🐾',
  'Akşamın en güzel işi: bir çiçek açtırmak 🌼',
  'Mırr. Tercümesi: vitamin zamanı 💛'
];
// 22:30 bildirimi, yalnızca içilmediyse
const LATE = [
  'Kedi hâlâ bekliyor… Vitamini unutmayalım 🐾',
  'Küçük bir hatırlatma: bu akşamki tomurcuk hâlâ kapalı 🌼',
  'Şişe kenara yaklaşıyor. Bilginiz olsun 🐾',
  'Yarım saattir çok sabırlıyım. Takdirinize sunarım.',
  'Uyumadan önce bir vitamin, bir çiçek 🌼',
  'Hâlâ nöbetteyim. Vitamininizi bekliyorum 🐾',
  'Bir kez daha miyav. Sonra söz, susuyorum.'
];
const TEST = ['Deneme bildirimi: kedi hazır, akşam 22:00’de görüşürüz 🐾'];
const siradaki = (liste, day) => liste[Math.round(Date.parse(day) / 864e5) % liste.length];

// Bu akşam vitaminini içmemiş telefonlar: [[bildirimAdresi, kayıt], ...]
async function bekleyenler(day) {
  const hepsi = Object.entries(await telefonlar());
  if (await redis.get('taken:' + day)) return { hepsi, kalan: [] };
  const icen = new Set((await redis.smembers('icti:' + day)) || []);
  return { hepsi, kalan: hepsi.filter(([adres]) => !icen.has(kisa(adres))) };
}

// cron-job.org bu adresi 22:00 ve 22:30'da çağırır: /api/cron
// Hangi bildirimin gideceğine Türkiye saatine bakarak kendisi karar verir.
// Aynı akşam aynı bildirim bir kez gider, adres kaç kez açılırsa açılsın.
// /api/cron?bak=1 hiçbir şey göndermez, yalnızca bu akşamın durumunu gösterir.
export default async function handler(req, res) {
  if (process.env.CRON_SECRET && String(req.query.key || '') !== process.env.CRON_SECRET)
    return res.status(401).json({ ok: false });

  const day = istanbulDay();
  const { h, m } = istanbulTime();
  const kind = h === 22 && m < 30 ? 'main' : (h === 22 || h === 23) ? 'late' : 'test';
  const { hepsi, kalan } = await bekleyenler(day);

  if (req.query.bak) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: true, bak: true, day, telefon: hepsi.length, bekleyen: kalan.length,
      saat22: { gitti: !!(await redis.get(`sent:${day}:main`)), metin: siradaki(MAIN, day) },
      saat2230: { gitti: !!(await redis.get(`sent:${day}:late`)), metin: siradaki(LATE, day) }
    });
  }

  const hedef = kind === 'test' ? hepsi : kalan;
  if (kind !== 'test' && !hedef.length)
    return res.status(200).json({ ok: true, kind, skipped: 'already taken', day });

  // tekrar gönderimi engelle (deneme bildirimi saatte en fazla bir kez)
  const lock = kind === 'test' ? `sent:${day}:test:${h}` : `sent:${day}:${kind}`;
  if (!(await redis.set(lock, '1', { nx: true, ex: 60 * 60 * 48 })))
    return res.status(200).json({ ok: true, kind, skipped: 'already sent', day });

  const { publicKey, privateKey } = await getVapid();
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:vitamin@example.com', publicKey, privateKey);

  const payload = JSON.stringify({ title: 'Vitamin saati', body: siradaki(kind === 'late' ? LATE : kind === 'test' ? TEST : MAIN, day) });
  let sent = 0, removed = 0;

  await Promise.all(hedef.map(async ([adres, kayit]) => {
    try {
      await webpush.sendNotification(typeof kayit === 'string' ? JSON.parse(kayit) : kayit, payload, { TTL: 60 * 60, urgency: 'high' });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) { await redis.hdel('subs', adres); removed++; }
    }
  }));

  res.status(200).json({ ok: true, kind, day, sent, removed });
}
