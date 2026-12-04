# Serverga joylash — bugun, 4 qadamda

Sayt **boʻsh** (namuna maqolalarsiz) holatda tayyor. Hamma narsani bitta skript oʻrnatadi.

## Oldindan tayyorlang
1. **Domen** (masalan `navqironnarpay.uz`). DNS sozlamasida `A` yozuv qoʻshing: `@` va `www` → VPS IP manzili. (Yangilanishi 5–60 daqiqa olishi mumkin.)
2. **VPS**: Ubuntu 22.04 yoki 24.04, 1–2 GB RAM, SSH kirish maʼlumoti (IP, foydalanuvchi, parol).

## 1-qadam. Loyihani serverga yuboring (oʻz kompyuteringizdan)
```
scp NavqironNarpay-server-uchun.zip root@SERVER_IP:/root/
```
(Windows'da PowerShell yoki WinSCP ham boʻladi.)

## 2-qadam. Serverga kirib, bitta buyruq bilan oʻrnating
```
ssh root@SERVER_IP
apt-get update && apt-get install -y unzip
unzip NavqironNarpay-server-uchun.zip
bash NavqironNarpay/deploy/setup.sh navqironnarpay.uz sizning@emailingiz.uz
```
Skript 5–10 daqiqa ishlaydi va **admin uchun parol** soʻraydi (kamida 8 belgi, oʻzingiz oʻylab toping). U avtomatik: dasturlarni oʻrnatadi, backend'ni yigʻadi, maxfiy kalitni yaratadi, nginx va HTTPS'ni sozlaydi, devor va kunlik zaxira nusxani yoqadi.

## 3-qadam. Tekshiring
- `https://domen.uz` — sayt ochiladi ("Hozircha gazeta sonlari yuklanmagan").
- `https://domen.uz/admin` — login `admin`, parol — skriptda kiritganingiz.

## 4-qadam. Mijoz uchun sozlang (admin panelda)
1. **Parolni oʻzgartirish** tugmasi — mijozga yangi parol qoʻying.
2. **Yangi son yarating** (son raqami + sana) va birinchi maqolani qoʻshing.
3. **Biz haqimizda va Aloqa** — matn, telefon, manzil, Instagram/Telegram/Facebook havolalari.
4. Kerak boʻlsa: **Ijtimoiy tarmoqlarni ulash** (Telegram kanal, Facebook sahifa) va **Jonli efir**.

## Keyinchalik yangilash
Yangi loyiha papkasini serverga yuborib: `bash NavqironNarpay/deploy/update.sh` (maqolalar, rasmlar va sozlamalar saqlanib qoladi).

## Muammo boʻlsa
| Belgi | Nima qilish |
|---|---|
| Skript "API ishga tushmadi" desa | Pastida chiqqan xato matnini menga yuboring; yoki `journalctl -u navqiron -n 50` |
| Skript `dotnet publish` da toʻxtasa | Xato matnini yuboring (kodni kompilyatsiya qilib koʻrishning imkoni boʻlmagan) |
| HTTPS ulanmadi | DNS hali yangilanmagan: 10–30 daqiqa kutib `sudo certbot --nginx -d domen.uz -d www.domen.uz` |
| Sayt ochilmayapti | `sudo systemctl status navqiron nginx`, `sudo nginx -t` |
| Video yuklanmayapti | Hajm 50 MB dan oshmasin (YouTube havolasi qulayroq) |

## Muhim maʼlumotlar joylashuvi (zaxiralang!)
`/var/lib/navqiron/` — `navqiron.db` (maqolalar), `uploads/` (rasm/video), `keys/` (tokenlar kaliti). Kunlik zaxira `/var/backups/navqiron/` ga olinadi; uni vaqti-vaqti bilan oʻz kompyuteringizga ham koʻchiring.

## Telegram va Facebook
Tokenlar admin paneldan kiritiladi, bazada shifrlanadi. Telegram: @BotFather → bot → kanalga administrator qilish → panelga token va `@kanalnomi`. Facebook: sahifa ID va sahifa tokeni (Graph API Explorer, `me/accounts`). Meta API versiyasi `backend/NavqironNarpay.Api/appsettings.json` → `Social:FacebookApiVersion`.

## Xavfsizlik eslatmasi
Maxfiy kalit va parol `/etc/navqiron.env` da (faqat root oʻqiydi). Admin yaratilgach parol bu fayldan avtomatik oʻchiriladi. `/admin` manzili yashirin boʻlishi xavfsizlik emas — himoya parol, token, urinishlar cheklovi va HTTPS orqali.
