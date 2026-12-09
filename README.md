# Uji Paham Belajar: Core Service

Microservice backend untuk aplikasi **Uji Paham Belajar** (tema _Education & Learning Tools_, Tugas Besar TST × PWAM).
AI diposisikan sebagai **pendamping belajar, bukan penyedia jawaban instan**: penjelasan konsep tampil terbuka,
sedangkan hasil akhir (kode utuh / ringkasan final) **ditahan di backend (LOCKED)** sampai pengguna menulis ulang
intisari pemahamannya dan lolos _logic checkpoint_.

Kelompok **SakitKepala** (kelas K02). Dokumentasi PAWM lengkap: [`docs/18224012_18224080_Dokumentasi PAWM – Uji Paham Belajar.pdf`](<docs/18224012_18224080_Dokumentasi PAWM – Uji Paham Belajar.pdf>).

- **Base URL**: `https://sakitkepala.stei.site/api`
- **Dokumentasi interaktif (Swagger)**: `https://sakitkepala.stei.site/api/docs`
- **Kontrak OpenAPI**: `https://sakitkepala.stei.site/api/openapi.json` (salinan: [`docs/openapi.json`](docs/openapi.json))
- **Stack**: Python 3.12, FastAPI, SQLite (WAL), Nginx (gateway), Cloudflare Tunnel, Docker Compose
- **Aplikasi mobile (PWAM)**: folder [`app/`](app/README.md), React Native, Expo SDK 58, React Navigation 7, Expo SecureStore
- **Akun demo (server live)**: `demo@sakitkepala.test` / `UjiPaham123!` (paket Free, khusus demo)

---

## 1. Arsitektur

```
Aplikasi mobile / kelompok mitra
        │ HTTPS
        ▼
Cloudflare  sakitkepala.stei.site
        │ Cloudflare Tunnel (koneksi keluar dari STB, tanpa buka port)
        ▼
┌──────────────────────────── STB ─────────────────────────────┐
│ cloudflared ─► Nginx aaPanel :80 ─(/api/)─► 127.0.0.1:8085   │
│                                                │             │
│   Docker:  gateway (Nginx, rate limit, :80) ◄──┘             │
│                 │                                            │
│                 ▼                                            │
│            core-service :8000 (FastAPI) ─► SQLite (volume)   │
└──────────────────────────────────────────────────────────────┘
        core-service ──► Layanan AI eksternal (conformist)
        core-service ──► API mitra (ACL, opsional)
```

| Komponen                | Port                                       | Keterangan                                              |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------- |
| Cloudflare route        | `localhost:80`                             | Public hostname diarahkan ke Nginx aaPanel              |
| Nginx aaPanel           | `80`                                       | Meneruskan `/api/` ke `127.0.0.1:8085`                  |
| Gateway (Docker)        | `127.0.0.1:8085` di host, `80` di container | Hanya terbuka untuk localhost                           |
| core-service            | `8000`                                     | Hanya di jaringan Docker                                |

Port `80` milik Nginx aaPanel dan `8080` dipakai proyek lain di STB, jadi keduanya tidak dipakai untuk API ini.

Setiap container dibatasi memori dan CPU (`core-service` 256 MB / 0.5 CPU, `gateway` 64 MB, `tunnel` 128 MB).
Saat uji lokal, `core-service` memakai sekitar 60 MB RAM.

## 2. Pemetaan Makalah DDD ke Kode

| Bounded context (makalah)             | Jenis      | Modul                            | Isi                                                                                                     |
| ------------------------------------- | ---------- | -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Validasi Pemahaman                    | **Core**   | `validation.py`                  | Gatekeeper LOCKED/UNLOCKED, logic checkpoint maks. 3 percobaan, proof-of-learning, kurasi Q&A per topic |
| Orkestrasi Penjelasan & Kurasi Q&A AI | **Core**   | `ai_client.py` + `validation.py` | Penjelasan via API AI, penyimpanan pasangan Q&A konseptual                                              |
| Kuota & Langganan                     | Supporting | `quota.py`                       | Free 5 sesi/hari (WIB), Pro tanpa batas + ekspor                                                        |
| Agregasi Konteks & Integrasi Topik    | Supporting | `acl.py`, `public_api.py`        | ACL ke mitra; endpoint publik Q&A                                                                       |
| Autentikasi & Akses API               | Generic    | `security.py`, `auth_routes.py`  | JWT pengguna, `X-API-Key` mitra                                                                         |

| Relasi (Tabel 1 makalah)                  | Pola                     | Di kode                                                                       |
| ----------------------------------------- | ------------------------ | ----------------------------------------------------------------------------- |
| Layanan AI Eksternal → Validasi Pemahaman | Conformist               | `ai_client.py` mengikuti format penyedia; semua kegagalan dibungkus `AiError` |
| Kuota & Langganan → Validasi Pemahaman    | Customer–Supplier        | `validation.py` hanya memanggil `quota.status / try_consume / can_export`     |
| Autentikasi → Kuota, Validasi             | OHS / Published Language | `security.current_user` (JWT) dipakai semua rute pengguna                     |
| Siaran Belajar, Materi Belajar → kita     | Anti-Corruption Layer    | `acl.py`: penerjemah JSON mitra ke struktur internal                          |
| Kita → Materi Belajar, Siaran Belajar     | OHS / Published Language | `public_api.py`: kontrak JSON berversi `/api/public/v1`                       |

Mitigasi risiko pada makalah: _timeout + cache_ (`acl.py`), _pembatasan laju_ (Nginx per IP, `public_api.RateLimiter` per API key),
_versi kontrak_ (`/v1`, field `contract_version`).

### Aturan domain yang ditegakkan

1. Aplikasi mobile **tidak pernah** menerima `final_result` sebelum status `UNLOCKED` (diuji di `tests/test_gatekeeper.py`).
2. Checkpoint maksimal `MAX_ATTEMPTS` (3). Habis → tetap `LOCKED` permanen (`locked_final: true`).
3. Tulisan yang hampir identik dengan penjelasan (≥ 60% potongan 5-kata sama) ditolak sebagai salinan mentah.
4. Lolos → status `UNLOCKED`, `copy_enabled: true`, dan tercatat di riwayat **proof-of-learning**.
5. Paket Free dibatasi `FREE_DAILY_QUOTA` (5) sesi per hari (zona WIB). Pro tanpa batas dan dapat **ekspor** (hasil akhir + catatan pemahaman).
6. Bila AI gagal, **kuota/percobaan pengguna tidak terpotong**.
7. Pengguna hanya bisa mengakses sesi miliknya sendiri.

## 3. Autentikasi

| Pemanggil                         | Mekanisme                                                                  |
| --------------------------------- | -------------------------------------------------------------------------- |
| Pengguna aplikasi                 | `Authorization: Bearer <JWT>` dari `POST /api/auth/login` (berlaku 1 jam)  |
| Kelompok mitra (server ke server) | Header `X-API-Key: <key>`, satu key per kelompok, batas 60 panggilan/menit |
| Publik                            | Hanya `GET /api/health`                                                    |

## 4. Daftar Endpoint

| Method | Path                              | Auth    | Keterangan                                                        |
| ------ | --------------------------------- | ------- | ----------------------------------------------------------------- |
| GET    | `/api/health`                     | –       | Cek hidup                                                         |
| POST   | `/api/auth/register`              | –       | Daftar (email + password ≥ 8 karakter)                            |
| POST   | `/api/auth/login`                 | –       | Mengembalikan JWT                                                 |
| GET    | `/api/auth/me`                    | JWT     | Profil dan paket                                                  |
| GET    | `/api/subscription`               | JWT     | Paket, kuota terpakai, sisa                                       |
| POST   | `/api/subscription/upgrade`       | JWT     | **Simulasi** upgrade ke Pro (`SUBSCRIPTION_SIMULATION=true`)      |
| POST   | `/api/subscription/downgrade`     | JWT     | Simulasi kembali ke Free                                          |
| POST   | `/api/sessions`                   | JWT     | Mulai sesi `{topic, question}` → penjelasan terbuka, hasil LOCKED |
| GET    | `/api/sessions`                   | JWT     | Daftar sesi milik sendiri                                         |
| GET    | `/api/sessions/{id}`              | JWT     | Detail sesi; `final_result` hanya bila UNLOCKED                   |
| POST   | `/api/sessions/{id}/checkpoint`   | JWT     | Kirim intisari `{summary}` (30-2000 karakter)                     |
| GET    | `/api/sessions/{id}/export`       | JWT     | Ekspor (UNLOCKED + Pro)                                           |
| GET    | `/api/sessions/{id}/references`   | JWT     | Sesi siaran + materi mitra untuk topic sesi (ACL)                 |
| GET    | `/api/references?topic=`          | JWT     | Sama, berdasarkan topic; dipakai aplikasi ke **layanan integrasi** |
| GET    | `/api/partners/classes`           | JWT     | Katalog semua kelas video NobarIlmu (layanan integrasi)           |
| GET    | `/api/partners/classes/{ref}`     | JWT     | Kelas video NobarIlmu + daftar video YouTube (layanan integrasi)  |
| GET    | `/api/partners/materials/{ref}`   | JWT     | Materi LensAjar satu topik dari hasil scan (layanan integrasi)    |
| POST   | `/api/partners/scan-image`        | JWT     | Scan foto benda `{image, mime_type}` lewat LensAjar → topik       |
| GET    | `/api/proof-of-learning`          | JWT     | Riwayat bukti belajar                                             |
| GET    | `/api/public/v1/qa?topic=`        | API key | Pasangan Q&A per topic (untuk FAQ Materi Belajar)                 |
| GET    | `/api/public/v1/questions?topic=` | API key | Daftar pertanyaan (pemantik diskusi Siaran Belajar)               |
| GET    | `/api/public/v1/topics`           | API key | Topic yang tersedia + jumlah Q&A                                  |
| POST   | `/api/public/v1/sessions`         | API key | Mitra mulai sesi `{external_user_id, topic, question}` bebas → LOCKED |
| GET    | `/api/public/v1/sessions?external_user_id=` | API key | Riwayat sesi satu pengguna mitra                        |
| GET    | `/api/public/v1/sessions/{id}?external_user_id=` | API key | Detail sesi; `final_result` hanya bila UNLOCKED    |
| POST   | `/api/public/v1/sessions/{id}/checkpoint` | API key | Checkpoint `{external_user_id, summary}` → UNLOCKED bila lolos |

Kode status penting: `401` kredensial salah, `403 LOCKED / PRO_REQUIRED` untuk ekspor, `404` sesi bukan milikmu,
`409 ATTEMPTS_EXHAUSTED / ALREADY_UNLOCKED`, `422` input tidak valid, `429 QUOTA_EXCEEDED / PARTNER_QUOTA_EXCEEDED` atau terkena rate limit, `503` AI tidak tersedia.

### Contoh request

```bash
BASE=https://sakitkepala.stei.site/api

# Daftar + login
curl -X POST $BASE/auth/register -H "Content-Type: application/json" \
  -d '{"email":"uji@example.com","password":"Rahasia123"}'
TOKEN=$(curl -s -X POST $BASE/auth/login -H "Content-Type: application/json" \
  -d '{"email":"uji@example.com","password":"Rahasia123"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

# Mulai sesi: penjelasan terbuka, final_result = null
curl -X POST $BASE/sessions -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"topic":"rekursi","question":"Buatkan fungsi faktorial rekursif"}'

# Logic checkpoint (ganti {id})
curl -X POST $BASE/sessions/{id}/checkpoint -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"summary":"Rekursi memecah masalah menjadi versi lebih kecil sampai kasus dasar, lalu hasilnya digabung kembali."}'

# Untuk kelompok mitra
curl "$BASE/public/v1/qa?topic=rekursi" -H "X-API-Key: <API_KEY_KELOMPOKMU>"

# Kelompok mitra memulai sesi dengan pertanyaan bebas atas nama penggunanya
curl -X POST $BASE/public/v1/sessions -H "X-API-Key: <API_KEY_KELOMPOKMU>" -H "Content-Type: application/json"   -d '{"external_user_id":"user-42","topic":"rekursi","question":"Kenapa rekursi butuh kasus dasar?"}'
curl -X POST $BASE/public/v1/sessions/{id}/checkpoint -H "X-API-Key: <API_KEY_KELOMPOKMU>" -H "Content-Type: application/json"   -d '{"external_user_id":"user-42","summary":"Tanpa kasus dasar fungsi memanggil dirinya terus sampai stack habis, jadi harus ada titik berhenti."}'
```

Respons `GET /api/public/v1/qa?topic=rekursi`:

```json
{
  "contract_version": "1.0",
  "topic": "rekursi",
  "count": 2,
  "items": [
    { "question": "Apa itu rekursi?", "answer": "..." },
    { "question": "Mengapa rekursi penting dipahami?", "answer": "..." }
  ]
}
```

## 5. Cara Mendapat Akses (untuk kelompok mitra)

1. Buka issue di repositori ini atau hubungi kontak di API Registry.
2. Kami memberi **satu API key** atas nama kelompokmu dan **satu akun uji** (email + password).
3. Panggil endpoint `/api/public/v1/*` dengan header `X-API-Key`. Batas **60 panggilan/menit** per key; kena batas → `429` + `Retry-After`.
4. Topic dicocokkan secara **persis** (tidak peka huruf besar/kecil). Pakai `/topics` untuk melihat topic yang tersedia.
5. Topic tanpa data mengembalikan `200` dengan `count: 0`. Tangani sebagai kondisi biasa, bukan error.
6. **Sesi belajar dari sistem mitra** (`/api/public/v1/sessions`): kirim pertanyaan bebas atas nama penggunamu lewat
   `external_user_id` (ID di sistemmu, 1-64 karakter `A-Z a-z 0-9 . _ : @ -`). Alurnya sama dengan aplikasi kami:
   `explanation` langsung terbuka, `final_result` ditahan (`LOCKED`) sampai penggunamu lolos checkpoint (maks. 3 percobaan).
   Sesi hanya bisa diakses oleh API key yang membuatnya dengan `external_user_id` yang sama. Kuota: 5 sesi/hari per
   `external_user_id` dan `PARTNER_DAILY_QUOTA` (default 100) sesi/hari per kelompok (`429 PARTNER_QUOTA_EXCEEDED`).
   Endpoint ini memanggil AI: pakai timeout klien 35-60 detik.

## 6. Konfigurasi (`.env`)

Salin `.env.example` ke `.env`, isi, lalu `chmod 600 .env`. **Jangan di-commit.**

| Variabel                               | Keterangan                                                             |
| -------------------------------------- | ---------------------------------------------------------------------- |
| `JWT_SECRET`                           | Wajib, ≥ 32 karakter (`openssl rand -hex 32`)                          |
| `TUNNEL_TOKEN`                         | Wajib, dari dashboard Cloudflare                                       |
| `API_KEYS`                             | `nama:key,nama2:key2`, satu per kelompok mitra                         |
| `FREE_DAILY_QUOTA` / `MAX_ATTEMPTS`    | 5 / 3                                                                  |
| `PARTNER_DAILY_QUOTA`                  | Sesi AI per kelompok mitra per hari (default 100)                      |
| `SUBSCRIPTION_SIMULATION`              | `true` = tombol upgrade Pro berupa simulasi                            |
| `AI_PROVIDER`                          | `mock` (dev/test) atau `http` (API kompatibel OpenAI chat completions) |
| `AI_API_URL`, `AI_API_KEY`, `AI_MODEL` | Wajib bila `AI_PROVIDER=http`. `AI_API_URL` = URL lengkap sampai `/chat/completions` |
| `PARTNERS_ENABLED` + `PARTNER_*`       | Integrasi ACL ke Siaran Belajar / Materi Belajar (LensAjar, lihat bagian 9) |

## 7. Menjalankan

### Uji lokal tanpa Docker

```bash
cd core-service
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
pytest -q                                   # 71 test
JWT_SECRET=$(openssl rand -hex 32) DB_PATH=./dev.db uvicorn app.main:app --port 8000
# buka http://localhost:8000/api/docs
```

### Deploy di STB

```bash
git clone https://github.com/anisaalhaqi/SakitKepala-backend.git && cd SakitKepala-backend
cp .env.example .env && nano .env && chmod 600 .env
docker compose up -d --build core-service gateway
docker compose ps                           # core-service (healthy), gateway PORTS 127.0.0.1:8085->80/tcp
curl http://localhost:8085/api/health       # dari dalam STB
docker stats --no-stream; free -h
```

Di STB, gateway dipetakan ke `127.0.0.1:8085:80` (bukan 8080) dan Nginx aaPanel meneruskan `/api/` ke port tersebut.
Pemetaan ini disimpan di `docker-compose.override.yml` yang **hanya ada di STB** (dibaca otomatis oleh Docker Compose dan
tidak tersentuh `git reset`). Buat sekali saat deploy pertama:

```bash
cat > docker-compose.override.yml <<'YML'
services:
  gateway:
    ports:
      - "127.0.0.1:8085:80"
YML
```

**Selalu sebutkan service `core-service gateway`** saat `docker compose up` di STB. Tunnel Cloudflare di STB sudah
berjalan di luar Docker (diarahkan ke Nginx aaPanel `localhost:80`). Bila container `tunnel` ikut dinyalakan dengan token
yang sama, Cloudflare membagi request ke dua konektor dan konektor container (yang tidak mengenal `localhost:80`) membalas
**502**. Bila terlanjur menyala: `docker compose stop tunnel && docker compose rm -f tunnel`.

Memperbarui kode di STB (berkas `.env` tidak tersentuh karena tidak dilacak Git):

```bash
git status                                  # pastikan tidak ada perubahan lokal yang perlu disimpan
git fetch origin && git reset --hard origin/main
docker compose up -d --build core-service gateway
```

Mengubah isi `.env` cukup diikuti `docker compose up -d core-service` (container dibuat ulang dengan nilai baru).

Tes lokal di laptop (bukan STB): `docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build core-service gateway`,
lalu buka `http://localhost:8080/api/docs`. Aplikasi mobile dapat diarahkan ke backend lokal ini lewat `http://10.0.2.2:8080/api` (emulator Android)
atau `http://<IP LAN komputer>:8080/api` (HP fisik).

### Cloudflare Tunnel

1. Pesan nama kelompok di **API Registry**.
2. Dashboard Cloudflare akun kelas → **Networks → Tunnels → Create a tunnel → Cloudflared**, nama `k02-SakitKepala` (kelas-namakelompok).
3. Salin hanya string setelah `--token` ke `TUNNEL_TOKEN` di `.env`. Jangan jalankan perintah `docker run` yang ditampilkan.
4. **Public Hostname**: subdomain `sakitkepala`, domain `stei.site` (K02), Type **HTTP**, URL **`localhost:80`** (Nginx aaPanel, yang meneruskan `/api/` ke gateway di `127.0.0.1:8085`).
5. `docker compose up -d`, tunnel harus berstatus _Healthy_. Lalu logout dari Cloudflare.

### Smoke test dari luar STB

```bash
python scripts/smoke_test.py https://sakitkepala.stei.site --api-key <KEY_MITRA>
```

### Backup

```bash
docker compose cp core-service:/data/app.db ./backup-$(date +%F).db
```

### Layanan integrasi (Tugas 3, di luar STB)

Integrasi ke kelompok mitra **tidak berjalan di STB**. Image yang sama dijalankan di laptop / server lain dengan
`SERVICE_MODE=integration`: hanya `GET /api/references?topic=`, `/api/partners/*` dan `/api/health` yang dipasang, tanpa database dan AI.
Token login dari aplikasi diverifikasi dengan `JWT_SECRET` yang sama dengan STB.

```bash
cp .env.integration.example .env.integration   # isi JWT_SECRET (= milik STB), key LensAjar dan key NobarIlmu
docker compose -f docker-compose.integration.yml up -d --build
curl http://localhost:8100/api/health          # "service":"SakitKepala-integration"
```

**HTTPS publik untuk APK release.** Android memblokir `http://` biasa di APK release, jadi layanan integrasi
dibuka lewat **tunnel Cloudflare kedua** (terpisah dari tunnel STB) dengan hostname `sakitkepala-int.stei.site`:

1. Dashboard Cloudflare → **Networks → Tunnels → Create a tunnel → Cloudflared**, nama `k02-SakitKepala-integrasi`.
2. **Public Hostname**: subdomain `sakitkepala-int`, domain `stei.site`, Type **HTTP**, URL **`integration:8000`**
   (nama service di `docker-compose.integration.yml`, karena cloudflared berjalan di jaringan Docker yang sama).
3. Salin token tunnel ini ke berkas terpisah (tidak di-commit, tidak masuk ke container integrasi):

```bash
cp .env.integration.tunnel.example .env.integration.tunnel   # isi TUNNEL_TOKEN tunnel integrasi
docker compose -f docker-compose.integration.yml --profile tunnel up -d --build
curl https://sakitkepala-int.stei.site/api/health            # "service":"SakitKepala-integration"
```

APK release memakai `EXPO_PUBLIC_INTEGRATION_URL=https://sakitkepala-int.stei.site/api` dari `app/eas.json`.
Laptop/server yang menjalankan layanan ini harus menyala selama demo. Untuk uji cepat di jaringan yang sama (Expo Go)
cukup `http://<IP-laptop>:8100/api` tanpa tunnel.
Bila layanan integrasi mati, blok "Belajar lebih lanjut" (kelas video NobarIlmu + materi LensAjar) disembunyikan dan alur belajar tetap berjalan.

## 8. Pengujian

`pytest -q` di `core-service/` menjalankan 71 test: auth, gatekeeper (LOCKED/UNLOCKED, 3 percobaan, anti-salinan),
kuota Free/Pro dan reset harian, ekspor, endpoint publik (API key, rate limit, tidak membocorkan data internal),
serta ACL (variasi skema mitra, NobarIlmu, LensAjar + fallback scan, mitra mati, cache basi).

## 9. Asumsi dan Keterbatasan

- **Penilaian checkpoint**: dengan `AI_PROVIDER=http`, penilai AI menilai pemahaman setelah lolos pemeriksaan anti-salinan. Bila penilai AI mati, percobaan tidak dihitung (`503`).
  Mode `mock` hanya mencocokkan kata kunci dan tidak boleh dipakai saat penilaian.
- **Ekspor**: salin hasil tersedia bagi semua pengguna setelah UNLOCKED; **ekspor** (hasil akhir + catatan pemahaman) khusus Pro, mengikuti bagian model bisnis makalah.
- **Pembayaran** tidak diimplementasikan; upgrade Pro adalah simulasi.
- **Materi terkait dari LensAjar** (kelompok Dita, `https://imut.stei.site/api`): `GET /content/{topic_slug}` mengembalikan
  ringkasan, poin penting, dan tautan bacaan satu topik. ACL menerjemahkannya menjadi item `materials`
  (`title`, `summary`, `key_points`, `url`). Katalog LensAjar terbatas (mis. `fotosintesis`, `gravitasi`, `gizi-seimbang`,
  `lingkaran`, `bangun-datar`). Bila topik tidak ada (`404`) dan `PARTNER_MATERI_SCAN_PATH=/scan` diisi, topic dikirim ke
  `POST /scan {"object": topic}` (AI LensAjar, bisa ~10 detik, timeout `PARTNER_SLOW_TIMEOUT`), lalu kandidat topiknya ditampilkan
  dan kandidat pertama dilengkapi lewat `GET /content/{id}`. Scan gagal = `unavailable`; tidak ada kandidat = `empty`.
  Dikonfigurasi di layanan integrasi (`.env.integration`, lihat bagian 7), bukan di STB.
- **Kelas video terkait dari NobarIlmu** (kelompok Fariz/Riko, `https://kelompokfarizriko.stei.site/api`, header `X-API-Key`):
  `GET /classes?q={topic}` (cari di judul), lalu `GET /classes?tag={keyword}` untuk tiap kata kunci topic; hasil digabung tanpa
  duplikat dan diterjemahkan ke item `live_sessions` (`title`, `description` = "kategori · n video · m menit", `tags`).
  Katalog NobarIlmu masih kecil (Batik, Sains di Dapur, Siaga Banjir), jadi sebagian besar topik tampil `empty`.
  Tiap kelas membawa `ref` (slug NobarIlmu); tombol **Lihat video** di Detail Sesi membuka layar Kelas Video
  (`GET /api/partners/classes/{ref}` → `GET /classes/{slug}` NobarIlmu) dan tiap video dibuka di YouTube.
  Katalog semua kelas (`GET /api/partners/classes`) bisa dibuka kapan saja dari tab Belajar → **Kelas video**, dan dari
  Detail Sesi bila tidak ada kelas yang cocok dengan topic.
  `GET /rooms` dan `GET /videos/{id}/notes` belum dipakai (ruang nobar butuh akun NobarIlmu).
- **Scan benda (LensAjar)**: tab Belajar → **Scan benda**. Foto dikecilkan ke lebar 768 px di HP, lalu
  `POST /api/partners/scan-image` meneruskannya ke `POST /scan/image` LensAjar (tidak disimpan; 502/putus koneksi dicoba ulang hingga 3 kali, timeout tidak diulang; kegagalan dicatat di log).
  Hasilnya topik belajar; **Lihat materi** memanggil `GET /api/partners/materials/{ref}`, **Belajar topik ini** mengisi
  kolom topik sesi baru. Status: `ok`, `not_recognized` (foto tidak jelas), `unavailable`, `disabled`.
- **ACL mitra** dimatikan secara default (`/references` menjawab `disabled`).
  Bila mitra mati atau dimatikan, aplikasi menyembunyikan bagian referensi dan checkpoint tetap berjalan normal. Path endpoint mitra (`PARTNER_*_PATH`) harus disesuaikan dengan kontrak mereka di API Registry.
  Aturan STB melarang layanan integrasi (Tugas 3) berjalan di STB, sehingga `acl.py` dijalankan sebagai layanan integrasi
  terpisah (`SERVICE_MODE=integration`, `docker-compose.integration.yml`).
- Data uji saja; jangan simpan data pribadi asli pengguna di STB.
