# Vitamin Saati: Yasemin Hanım'ın penceresi

Her akşam 22:00'de vitamini hatırlatan, kedili ve yaseminli iPhone uygulaması.

- Pencerenin dışı gerçek saate, mevsime ve o geceki aya göre değişir.
- İçilen her vitamin, pencereyi saran yaseminde kalıcı bir çiçek olur. Her çiçekte kedinin o gece yazdığı bir not vardır.
- 22:00'de bildirim gider. Vitamin içilmediyse 22:30'da bir kez daha gider, içildiyse gitmez.

## Önemli
Çiçekler yalnızca telefonda durur. Uygulamayı ana ekrandan silmek çiçekleri de siler.
Yeni sürüm için silmeye gerek yok: uygulamayı kapatıp açmak yeterli.

## Nasıl çalışıyor
| Parça | Görevi |
|---|---|
| `index.html` | Uygulamanın tamamı (çizimler, sesler ve yazı tipleri içinde) |
| `sw.js` | Bildirimi gösterir, internet yokken uygulamayı açar |
| `api/cron.js` | 22:00 ve 22:30 bildirimleri. cron-job.org her akşam bu adresi çağırır |
| `api/taken.js` | "Bu akşam içildi" bilgisi, telefon başına tutulur, 3 gün sonra silinir |
| `api/subscribe.js`, `api/config.js` | Telefonun bildirim kaydı |
| `lib/redis.js` | Veri deposu bağlantısı (Upstash). Bildirim anahtarları kendiliğinden oluşur |

## Değiştirmek isterseniz
- Kedinin notları ve sözleri: `index.html` içinde `NOTLAR` ve `SOZ`
- Bildirim metinleri: `api/cron.js` içinde `MAIN` ve `LATE`
- Saat: `index.html` içinde `SAAT`, `api/cron.js` içindeki saat kontrolü ve cron-job.org'daki iki görev birlikte değişmeli

## Kontrol
- `/api/cron?bak=1` hiçbir şey göndermez; bu akşamın bildirimlerinin gidip gitmediğini gösterir.
- `/api/cron` adresini gündüz açmak kayıtlı telefonlara deneme bildirimi gönderir (saatte en fazla bir kez).
