"""Entry point FastAPI. Semua rute di bawah /api agar cocok dengan Base URL https://<nama>.stei.fun/api."""
from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException

from . import acl, auth_routes, db, partner_sessions, public_api, quota, validation
from .config import get_settings

log = logging.getLogger("SakitKepala")

# Dibaca saat impor karena menentukan rute yang dipasang. Layanan integrasi (Tugas 3) tidak boleh di STB.
INTEGRATION_MODE = os.getenv("SERVICE_MODE", "core").strip().lower() == "integration"

DESCRIPTION = """
Core service **Uji Paham Belajar**: AI sebagai pendamping belajar, bukan penyedia jawaban instan.

## Tentang Uji Paham Belajar

Pengguna membaca penjelasan sebuah topik, lalu AI menguji pemahamannya lewat *logic checkpoint*
sebelum hasil akhir dibuka. Tujuannya agar pengguna benar-benar paham, bukan sekadar menerima jawaban instan.

API ini ditujukan untuk dua jenis konsumen:

* **Aplikasi pengguna**: memakai `Authorization: Bearer <JWT>` (masa berlaku default 1 jam)
* **Kelompok mitra**: memakai `X-API-Key` untuk akses server-ke-server

## Mulai menggunakan API

1. Daftar lewat `POST /api/auth/register` (email valid + password 8–128 karakter) atau login lewat `POST /api/auth/login`.
2. Tekan **Authorize**, lalu tempel token JWT (Swagger menambahkan awalan `Bearer` otomatis).
3. Buat sesi dengan `POST /api/sessions` dan baca `explanation` yang dikembalikan (`final_result` masih `null`, status `LOCKED`).
4. Kirim intisari pemahaman dengan kata-kata sendiri (`summary`, 30–2000 karakter) lewat `POST /api/sessions/{sid}/checkpoint` agar `final_result` terbuka (`UNLOCKED`).
5. Untuk kelompok mitra: minta `X-API-Key` ke tim, lalu pakai endpoint `/api/public/v1/*`: Q&A konseptual per topic (GET), atau mulai sesi belajar dengan pertanyaan bebas lewat `POST /api/public/v1/sessions` (alur LOCKED -> checkpoint -> UNLOCKED yang sama, pengguna mitra dikenali lewat `external_user_id`).

## Aturan data penting

| Topik | Perilaku layanan |
|---|---|
| Hasil akhir (`final_result`) | Terbuka (`UNLOCKED`) hanya setelah lolos *logic checkpoint* (maks. 3 percobaan per sesi; habis -> terkunci permanen dengan `locked_final: true`). Ringkasan dengan kemiripan >= 60% potongan 5-kata terhadap penjelasan ditolak sebagai salinan mentah. |
| Autentikasi & privasi | Aplikasi pengguna memakai JWT (`Authorization: Bearer <JWT>`), kelompok mitra memakai `X-API-Key`. Pengguna hanya dapat mengakses sesi miliknya sendiri (`404` bila milik pengguna lain). |
| Kuota | Paket **Free**: maksimal **5 sesi/hari** (reset pukul 00:00 WIB) dan tetap bisa menyalin hasil setelah `UNLOCKED` (`copy_enabled: true`). Paket **Pro**: sesi **tanpa batas harian** (`limit: null`) serta akses ekspor hasil akhir & catatan pemahaman. |
| Langganan | Endpoint `/api/subscription/upgrade` dan `/api/subscription/downgrade` langsung mengubah paket (`free` <-> `pro`) dalam mode simulasi (`SUBSCRIPTION_SIMULATION=true`). Jika `false`, endpoint mengembalikan `403`. |

## Ketahanan integrasi

* **Format error**: Error umum FastAPI mengembalikan `{"detail": "<pesan>"}`, sedangkan error bisnis terstruktur mengembalikan `{"detail": {"code": "<KODE>", "message": "<pesan>"}}`:
  * `401`: Token JWT / `X-API-Key` tidak ada, salah, atau kedaluwarsa.
  * `403`: `LOCKED` (belum lolos checkpoint), `PRO_REQUIRED` (ekspor khusus Pro), atau simulasi langganan dimatikan.
  * `404`: Sesi tidak ditemukan atau bukan milik pengguna.
  * `409`: `ALREADY_UNLOCKED` (sesi sudah terbuka) atau `ATTEMPTS_EXHAUSTED` (percobaan habis).
  * `422`: Validasi input gagal (mis. format email salah, password < 8 karakter, summary < 30 karakter).
  * `429`: `QUOTA_EXCEEDED` (kuota harian Free habis), `PARTNER_QUOTA_EXCEEDED` (kuota harian sesi kelompok mitra habis, default `100`) atau batas laju terlampaui (mitra: `60` panggilan/menit per key dengan header `Retry-After: 60`; gateway Nginx: `1 req/s` untuk `/api/auth/` dan `10 req/s` untuk `/api/`).
  * `503`: Database atau layanan AI eksternal sedang tidak tersedia.
* **Perilaku saat AI provider gagal**: Semua kegagalan jaringan/timeout/format dari penyedia AI dibungkus menjadi `503`. **Kuota harian** (`POST /api/sessions`) dan **jumlah percobaan checkpoint** (`POST /api/sessions/{sid}/checkpoint`) **tidak terpotong** bila AI gagal.
* **Saran timeout & ketahanan untuk mitra**:
  * Endpoint baca `/api/public/v1/qa`, `/questions`, `/topics` hanya membaca SQLite lokal tanpa panggilan AI; disarankan timeout klien **5–10 detik**. Topic tanpa Q&A mengembalikan `200` dengan `count: 0` (tangani sebagai data kosong biasa, bukan error).
  * Untuk endpoint yang memanggil AI (`/api/sessions`, `/api/public/v1/sessions`, dan `/checkpoint` keduanya), disarankan timeout minimal **35–60 detik** (timeout provider AI default `30s`, Nginx gateway `60s`).
  * Integrasi referensi mitra (`GET /api/sessions/{sid}/references`) selalu mengembalikan `200` dengan status per sumber (`ok`, `empty`, `stale`, `unavailable`, `disabled`); bila mitra lambat/mati (timeout `4s`), layanan inti tetap berjalan dan memakai cache `stale` bila tersedia.
"""

# Urutan list ini = urutan section di Swagger UI.
# "name" harus SAMA PERSIS dengan tags=[...] yang dipakai di router masing-masing.
TAGS = [
    {
        "name": "Autentikasi (generic)",
        "description": "Registrasi, login JWT, dan profil pengguna aplikasi.",
    },
    {
        "name": "Kuota & Langganan (supporting)",
        "description": "Cek paket aktif, sisa kuota harian, serta simulasi upgrade dan downgrade langganan.",
    },
    {
        "name": "Validasi Pemahaman (core)",
        "description": "Alur inti: buat sesi, baca penjelasan, kirim checkpoint, buka hasil akhir, ekspor (Pro), dan riwayat proof-of-learning.",
    },
    {
        "name": "Referensi mitra (ACL)",
        "description": "Anti-Corruption Layer ke layanan Siaran Belajar & Materi Belajar berdasarkan topic sesi (tahan gangguan dengan cache & status).",
    },
    {
        "name": "Public Q&A untuk mitra (OHS/PL)",
        "description": "Endpoint `/api/public/v1/*` berversi untuk kelompok mitra. Wajib header `X-API-Key` (batas 60 panggilan/menit).",
    },
    {
        "name": "Sesi belajar untuk mitra (OHS/PL)",
        "description": "Sistem mitra memulai sesi dengan pertanyaan bebas atas nama penggunanya (`external_user_id`). Hasil akhir tetap ditahan sampai logic checkpoint lolos. Wajib `X-API-Key`; memotong kuota harian per pengguna mitra dan per kelompok mitra.",
    },
    {
        "name": "Health",
        "description": "Pengecekan kesehatan layanan dan koneksi database.",
    },
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()  # gagal cepat bila konfigurasi salah
    if INTEGRATION_MODE:
        log.info("SERVICE_MODE=integration: hanya referensi mitra (ACL) + health, tanpa database.")
    else:
        db.init_db()
        if s.ai_provider == "mock":
            log.warning("AI_PROVIDER=mock: hanya untuk pengembangan. Ganti ke 'http' sebelum demo/penilaian.")
    yield


app = FastAPI(
    title="Uji Paham Belajar - Core Service",
    version="1.0.0",
    description=DESCRIPTION,
    openapi_tags=TAGS,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
    lifespan=lifespan,
)

app.include_router(acl.router)  # GET /api/references?topic= (tanpa database)
if not INTEGRATION_MODE:
    app.include_router(auth_routes.router)
    app.include_router(quota.router)
    app.include_router(validation.router)
    app.include_router(acl.session_router)
    app.include_router(public_api.router)
    app.include_router(partner_sessions.router)


@app.get(
    "/api/health",
    tags=["Health"],
    summary="Cek status microservice dan koneksi database",
)
def health():
    if INTEGRATION_MODE:
        return {"status": "ok", "service": "SakitKepala-integration", "version": app.version}
    try:
        with db.tx() as con:
            con.execute("SELECT 1").fetchone()
    except Exception:
        raise HTTPException(status_code=503, detail="database tidak bisa diakses")
    return {"status": "ok", "service": "SakitKepala-core", "version": app.version}
