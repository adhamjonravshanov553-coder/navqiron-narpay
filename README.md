## Loyiha haqida
"Navqiron Narpay" elektron gazeta sayti: maqolalar, admin panel va
Telegram/Facebook ga avtomatik joylash imkoniyati bor.

Loyihani AI (Claude) yordamida ishlab chiqdim: talablarni o'zim belgiladim,
natijani sinab ko'rdim va to'liq ishga tushirdim.

## Texnologiyalar
- Backend: C# (.NET 8), SQLite
- Frontend: HTML, CSS, JavaScript
- Server: Ubuntu 22.04 (VPS), Nginx, systemd
- HTTPS: Let's Encrypt (certbot)

## Men bajargan ishlar
- Loyiha g'oyasi, funksiyalar ro'yxati va talablarni belgilash
- Saytni sinash va kamchiliklarini aniqlash
- Shaxsiy VPS ni noldan sozlash (SSH, xavfsizlik tekshiruvi)
- Saytni serverga joylash (SFTP, Nginx, systemd xizmati)
- Domen sotib olish va DNS (A yozuvlar) ni ulash
- HTTPS o'rnatish, kunlik zaxira nusxa (backup) sozlash
- Serverda chiqqan xatolarni hal qilish (apt, nginx, DNS)

Sayt: https://navqironnarpay.uz
# NAVQIRON NARPAY — tuman gazetasi (Frontend + C# Backend)

```
NavqironNarpay/
├── backend/NavqironNarpay.Api/   ← ASP.NET Core 8 Web API (C#), SQLite, JWT
│   ├── Program.cs                  (barcha endpointlar)
│   ├── Models.cs                   (DB modellari + DTO)
│   ├── Seed.cs                     (namuna maqolalar, admin)
│   └── appsettings*.json
└── frontend/                       ← alohida statik sayt (HTML/CSS/JS)
    ├── index.html
    ├── img/ (logotip)
    ├── css/styles.css
    ├── js/ config.js · api.js · app.js
    └── admin/ (index.html · admin.js)  ← domen.uz/admin
```

## Ishga tushirish
**1) Backend** (.NET 8 SDK kerak: https://dotnet.microsoft.com/download)
```
cd backend/NavqironNarpay.Api
dotnet run
```
API: http://localhost:5000 · Swagger: http://localhost:5000/swagger
Birinchi ishga tushishda `navqiron.db` (SQLite) va namuna maqolalar avtomatik yaratiladi.

**2) Frontend** (ikkinchi terminalda)
```
cd frontend
python -m http.server 5500        # yoki VS Code "Live Server"
```
Brauzerda: http://localhost:5500 · Admin: http://localhost:5500/admin/

Serverga joylash: **DEPLOY.md** (bitta skript: `deploy/setup.sh`). Lokal test: **admin / 1234** (`appsettings.Development.json`). Serverga joylash: **DEPLOY.md** ga qarang — u yerda maxfiy kalit va parol muhit oʻzgaruvchilarida beriladi.

## API
| Metod | Yoʻl | Izoh |
|---|---|---|
| POST | /api/auth/login | token olish |
| GET | /api/issues · /api/issues/{id} | arxiv / son maqolalari |
| GET | /api/articles?q= | qidiruv |
| POST/PUT/DELETE | /api/issues, /api/articles | 🔒 admin |
| POST | /api/upload | 🔒 rasm/video (maks. 50 MB) |

Telegram/Facebook ga avtomatik joylash admin paneldan ulanadi (DEPLOY.md ga qarang).

Admin sahifasi saytda tugma sifatida koʻrinmaydi: manzilga `/admin` qoʻshib kiriladi (`frontend/admin/`).

**Jonli efir:** admin panelda YouTube efir havolasini qoʻyib "Efirni yoqish" bosiladi — sayt tepasida efir bloki chiqadi.
