"""Anti-Corruption Layer ke kelompok mitra: kelas video NobarIlmu (slot "siaran") dan materi LensAjar.

Format JSON mitra diterjemahkan ke struktur internal kita, jadi perubahan skema mitra tidak
menjalar ke konteks Validasi Pemahaman. Mitra mati/kosong => layanan inti tetap jalan
(timeout pendek + cache + status yang jelas), sesuai aturan "tahan gangguan".

Dimatikan secara default (PARTNERS_ENABLED=false). Dokumen tugas meminta layanan integrasi
(Tugas 3) tidak berjalan di STB: jalankan image yang sama dengan SERVICE_MODE=integration di laptop/server
lain (lihat docker-compose.integration.yml). Mode itu hanya memasang `router` (GET /api/references?topic=)
yang tidak membutuhkan database; token pengguna diverifikasi dengan JWT_SECRET yang sama.
Path endpoint mitra di env harus disesuaikan dengan kontrak mereka (OpenAPI/Postman di API Registry).
"""
from __future__ import annotations

import re
import time
import unicodedata
from collections import OrderedDict
from typing import Any, Callable, Literal
from urllib.parse import quote

import logging

import httpx
from fastapi import APIRouter, Depends, Path, Query
from pydantic import BaseModel, Field

from .config import get_settings
from .security import current_user, token_user_id
from .validation import load_own_session

MAX_ITEMS = 5
log = logging.getLogger("SakitKepala.acl")
_TRANSPORT: httpx.BaseTransport | None = None  # diisi test untuk mock mitra


# --------------------------------------------------------------- penerjemah (ACL)


def _unwrap(payload: Any) -> list:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for key in ("data", "items", "results", "sessions", "materials", "materi"):
            if isinstance(payload.get(key), list):
                return payload[key]
        if _first(payload, "title", "judul", "name"):  # satu objek (mis. LensAjar GET /content/{topik})
            return [payload]
    return []


def _s(value: Any, limit: int = 300) -> str:
    if value is None or isinstance(value, (dict, list)):
        return ""
    return str(value).strip()[:limit]


def _first(d: dict, *keys: str) -> Any:
    for k in keys:
        if d.get(k):
            return d[k]
    return None


def _tags(value: Any) -> list[str]:
    if isinstance(value, str):
        value = value.split(",")
    if not isinstance(value, list):
        return []
    return [t for t in (_s(x, 40) for x in value) if t][:8]


def _int(value: Any) -> int:
    return value if isinstance(value, int) and not isinstance(value, bool) and value > 0 else 0


def _class_summary(item: dict) -> str:
    """NobarIlmu tidak punya deskripsi kelas mini: 'Budaya · 4 video · 42 menit'."""
    parts = [_s(item.get("category"), 40)]
    if _int(item.get("videoCount")):
        parts.append(f"{item['videoCount']} video")
    if _int(item.get("totalDurationSec")):
        parts.append(f"{max(1, round(item['totalDurationSec'] / 60))} menit")
    return " · ".join(p for p in parts if p)


def translate_live_sessions(payload: Any) -> list[dict]:
    """Metadata sesi siaran / kelas video: title (wajib), description, tags (opsional)."""
    return translate_live_sessions_all(payload)[:MAX_ITEMS]


def translate_live_sessions_all(payload: Any, limit: int = 50) -> list[dict]:
    out = []
    for item in _unwrap(payload):
        if not isinstance(item, dict):
            continue
        title = _s(_first(item, "title", "judul", "name"))
        if not title:
            continue
        entry = {
            "title": title,
            "description": _s(_first(item, "description", "deskripsi"), 500) or _class_summary(item),
            "tags": _tags(_first(item, "tags", "tag")),
        }
        ref = _ref(item.get("slug"))
        if ref:  # bisa dibuka lewat GET /api/partners/classes/{ref} (daftar video)
            entry["ref"] = ref
        out.append(entry)
    return out[:limit]


_REF = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$")
_YOUTUBE_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")


def _ref(value: Any) -> str:
    """Id/slug mitra yang aman dipakai di path URL; selain itu dibuang."""
    text = _s(value, 120)
    return text if _REF.match(text) else ""


def _https(value: Any) -> str:
    url = _s(value, 500)
    return url if url.startswith("https://") else ""


def translate_class_detail(payload: Any) -> dict | None:
    """NobarIlmu GET /classes/{slug} -> kelas + video YouTube yang bisa diputar."""
    item = payload.get("data") if isinstance(payload, dict) and isinstance(payload.get("data"), dict) else payload
    if not isinstance(item, dict):
        return None
    title = _s(_first(item, "title", "judul", "name"))
    if not title:
        return None
    videos = []
    for video in item.get("videos") if isinstance(item.get("videos"), list) else []:
        if not isinstance(video, dict):
            continue
        youtube_id = _s(video.get("youtubeId"), 20)
        video_title = _s(video.get("title"))
        if not _YOUTUBE_ID.match(youtube_id) or not video_title:
            continue
        status = _s(video.get("status"), 20).lower()
        if status and status != "disetujui":  # sumbangan NobarIlmu baru tampil setelah disetujui kurator
            continue
        videos.append(
            {
                "title": video_title,
                "duration_sec": _int(video.get("durationSec")),
                "thumbnail_url": _https(video.get("thumbnailUrl")),
                "watch_url": f"https://www.youtube.com/watch?v={youtube_id}",
            }
        )
    return {
        "title": title,
        "description": _s(_first(item, "description", "deskripsi"), 500),
        "summary": _class_summary(item),
        "tags": _tags(item.get("tags")),
        "videos": videos[:20],
    }


def translate_scan_result(payload: Any) -> dict:
    """LensAjar POST /scan atau /scan/image -> benda yang dikenali + topik belajar."""
    if not isinstance(payload, dict):
        return {"object": None, "topics": []}
    detected = payload.get("detected") if isinstance(payload.get("detected"), dict) else {}
    name = _s(detected.get("name") or payload.get("object"), 80)
    topics = []
    for item in payload.get("candidate_topics") if isinstance(payload.get("candidate_topics"), list) else []:
        if not isinstance(item, dict):
            continue
        ref, title = _ref(item.get("id")), _s(_first(item, "topic", "title"))
        if not ref or not title:
            continue
        topics.append(
            {
                "ref": ref,
                "title": title,
                "subject": _s(item.get("subject"), 40),
                "level": _s(item.get("level"), 20),
                "minutes": _int(item.get("minutes")),
                "reason": _s(item.get("reason"), 300),
            }
        )
    return {
        "object": {"name": name, "emoji": _s(detected.get("emoji"), 8)} if name else None,
        "topics": topics[:MAX_ITEMS],
    }


def _resource_url(item: dict) -> Any:
    """URL langsung, atau URL sumber pertama (LensAjar: resources[{title,url}])."""
    url = _first(item, "url", "link", "href")
    if url:
        return url
    resources = item.get("resources")
    if isinstance(resources, list):
        for res in resources:
            if isinstance(res, dict) and res.get("url"):
                return res["url"]
    return None


def _points(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [p for p in (_s(x, 200) for x in value) if p][:5]


def translate_materials(payload: Any) -> list[dict]:
    """Referensi materi: title (wajib), url (hanya http/https), summary, key_points."""
    out = []
    for item in _unwrap(payload):
        if not isinstance(item, dict):
            continue
        title = _s(_first(item, "title", "judul", "name"))
        if not title:
            continue
        url = _s(_resource_url(item), 500)
        out.append(
            {
                "title": title,
                "url": url if url.startswith(("http://", "https://")) else "",
                "summary": _s(_first(item, "summary", "ringkasan", "description", "deskripsi"), 500),
                "key_points": _points(_first(item, "keyPoints", "key_points", "poin_penting")),
            }
        )
    return out[:MAX_ITEMS]


def translate_scan_candidates(payload: Any) -> list[tuple[str, dict]]:
    """LensAjar POST /scan -> [(id topik, materi ringkas)], dipakai bila topik tidak dikenal langsung."""
    if not isinstance(payload, dict) or not isinstance(payload.get("candidate_topics"), list):
        return []
    out = []
    for item in payload["candidate_topics"]:
        if not isinstance(item, dict):
            continue
        title = _s(_first(item, "topic", "title", "name"))
        if not title:
            continue
        material = {"title": title, "url": "", "summary": _s(item.get("reason"), 500), "key_points": []}
        out.append((_s(item.get("id"), 120), material))
    return out[:MAX_ITEMS]


# --------------------------------------------------------------- klien mitra


def topic_slug(topic: str) -> str:
    """'Gaya Gravitasi' -> 'gaya-gravitasi' (untuk mitra yang memakai id topik di path)."""
    text = unicodedata.normalize("NFKD", topic).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


_STOPWORDS = {"yang", "pada", "dalam", "untuk", "dengan", "dari", "atau", "tentang", "cara", "dasar"}


def topic_keywords(topic: str, limit: int = 3) -> list[str]:
    """'Mitigasi Bencana Banjir' -> ['mitigasi', 'bencana', 'banjir'] (untuk pencarian tag mitra)."""
    words = [w for w in topic_slug(topic).split("-") if len(w) >= 4 and w not in _STOPWORDS]
    return list(dict.fromkeys(words))[:limit]


def _fill(template: str, topic: str, keyword: str = "") -> str:
    return (
        template.replace("{topic_slug}", quote(topic_slug(topic), safe=""))
        .replace("{topic}", quote(topic, safe=""))
        .replace("{keyword}", quote(keyword, safe=""))
    )


def _send(client: httpx.Client, method: str, url: str, attempts: int = 2, **kwargs) -> httpx.Response:
    """Kirim ke mitra; gagal sesaat (5xx / koneksi putus) dicoba ulang sekali dengan jeda singkat.
    Timeout TIDAK diulang: pengguna sudah menunggu lama, dan mitra yang lambat tidak menjadi cepat."""
    for attempt in range(1, attempts + 1):
        try:
            resp = client.request(method, url, **kwargs)
        except (httpx.ConnectError, httpx.RemoteProtocolError) as exc:
            if attempt == attempts:
                raise
            log.warning("Mitra %s %s percobaan %d/%d gagal: %r", method, url, attempt, attempts, exc)
        else:
            if resp.status_code < 500 or attempt == attempts:
                return resp
            log.warning("Mitra %s %s percobaan %d/%d: HTTP %d", method, url, attempt, attempts, resp.status_code)
        time.sleep(_RETRY_DELAY * attempt)
    raise AssertionError("tidak terjangkau")


class PartnerClient:
    """GET ke satu atau beberapa path mitra (dipisah `|`, dicoba berurutan, hasil digabung).

    `{keyword}` di path diulang untuk tiap kata kunci topic. Bila semua kosong dan `scan_path` diisi,
    topic dikirim ke POST scan_path {"object": topic} (LensAjar), lalu id kandidat pertama dimasukkan ke
    `{topic_slug}` pada path utama untuk mengambil materi lengkapnya.
    """

    def __init__(
        self,
        base_url: str,
        path: str,
        api_key: str,
        translate: Callable[[Any], list[dict]],
        scan_path: str = "",
    ):
        self.base_url, self.path, self.api_key, self.translate = base_url, path, api_key, translate
        self.scan_path = scan_path
        self._cache: OrderedDict[str, tuple[float, list[dict]]] = OrderedDict()

    def _headers(self) -> dict:
        headers = {"Accept": "application/json", "User-Agent": "SakitKepalaBelajar/1.0"}
        if self.api_key:
            headers["X-API-Key"] = self.api_key
        return headers

    def _urls(self, topic: str) -> list[str]:
        urls = []
        for template in (p.strip() for p in self.path.split("|")):
            if not template:
                continue
            if "{keyword}" in template:
                urls += [_fill(template, topic, kw) for kw in topic_keywords(topic)]
            else:
                urls.append(_fill(template, topic))
        base = self.base_url.rstrip("/")
        return [base + u for u in dict.fromkeys(urls)]

    def _get(self, client: httpx.Client, url: str) -> Any:
        """None bila 404 (topik tidak ada di mitra); error lain dilempar (mitra bermasalah)."""
        resp = _send(client, "GET", url, headers=self._headers())
        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        return resp.json()

    def _lookup(self, client: httpx.Client, topic: str) -> list[dict]:
        items: list[dict] = []
        seen: set[str] = set()
        for url in self._urls(topic):
            payload = self._get(client, url)
            for item in self.translate(payload) if payload is not None else []:
                key = item["title"].lower()
                if key not in seen:
                    seen.add(key)
                    items.append(item)
            if len(items) >= MAX_ITEMS:
                break
        return items[:MAX_ITEMS]

    def _scan(self, topic: str) -> list[dict]:
        s = get_settings()
        base = self.base_url.rstrip("/")
        with httpx.Client(timeout=s.partner_slow_timeout, transport=_TRANSPORT) as client:
            resp = _send(client, "POST", base + self.scan_path, json={"object": topic}, headers=self._headers())
            if resp.status_code in (400, 404, 422):  # topik tidak dikenali: kosong, bukan mitra mati
                return []
            resp.raise_for_status()
            candidates = translate_scan_candidates(resp.json())
            if not candidates:
                return []
            first_id, first = candidates[0]
            template = self.path.split("|")[0].strip()
            if first_id and "{topic_slug}" in template:
                try:  # perkaya kandidat pertama dengan materi lengkap; gagal = tetap pakai ringkasan scan
                    url = base + template.replace("{topic_slug}", quote(first_id, safe=""))
                    full = self.translate(self._get(client, url) or [])
                    if full:
                        candidates[0] = (first_id, full[0])
                except (httpx.HTTPError, ValueError):
                    pass
        return [material for _, material in candidates]

    def fetch(self, topic: str) -> dict:
        s = get_settings()
        if not s.partners_enabled or not self.base_url:
            return {"status": "disabled", "items": []}

        now = time.monotonic()
        hit = self._cache.get(topic)
        if hit and now - hit[0] < s.partner_cache_ttl:
            return {"status": "ok" if hit[1] else "empty", "items": hit[1]}

        try:
            with httpx.Client(timeout=s.partner_timeout, transport=_TRANSPORT) as client:
                items = self._lookup(client, topic)
            if not items and self.scan_path:
                items = self._scan(topic)
        except (httpx.HTTPError, ValueError) as exc:
            log.warning("Mitra %s gagal untuk topic %r: %r", self.base_url, topic, exc)
            if hit:  # mitra mati: pakai data lama daripada kosong
                return {"status": "stale", "items": hit[1]}
            return {"status": "unavailable", "items": []}

        self._cache[topic] = (now, items)
        self._cache.move_to_end(topic)
        while len(self._cache) > 128:
            self._cache.popitem(last=False)
        return {"status": "ok" if items else "empty", "items": items}


_clients: dict[str, PartnerClient] | None = None


def reset_clients() -> None:
    global _clients
    _clients = None
    _detail_cache.clear()


def get_clients() -> dict[str, PartnerClient]:
    global _clients
    if _clients is None:
        s = get_settings()
        _clients = {
            "live_sessions": PartnerClient(s.siaran_base_url, s.siaran_path, s.siaran_api_key, translate_live_sessions),
            "materials": PartnerClient(
                s.materi_base_url, s.materi_path, s.materi_api_key, translate_materials, scan_path=s.materi_scan_path
            ),
        }
    return _clients


# --------------------------------------------------------------- endpoint

router = APIRouter(prefix="/api", tags=["Referensi mitra (ACL)"])  # tanpa database: aman di layanan integrasi
session_router = APIRouter(prefix="/api", tags=["Referensi mitra (ACL)"])  # butuh database sesi (microservice)


class PartnerBlock(BaseModel):
    status: str  # ok | empty | stale | unavailable | disabled
    items: list[dict]


class ReferencesOut(BaseModel):
    topic: str
    live_sessions: PartnerBlock
    materials: PartnerBlock


def _references_for(topic: str) -> ReferencesOut:
    clients = get_clients()
    return ReferencesOut(
        topic=topic,
        live_sessions=PartnerBlock(**clients["live_sessions"].fetch(topic)),
        materials=PartnerBlock(**clients["materials"].fetch(topic)),
    )


@router.get("/references", response_model=ReferencesOut, summary="Ambil referensi siaran & materi mitra untuk sebuah topic")
def references_by_topic(
    topic: str = Query(..., min_length=2, max_length=80, description="Topic sesi belajar"),
    _user_id: int = Depends(token_user_id),
):
    """Dipanggil aplikasi ke **layanan integrasi** (di luar STB). Selalu 200; kegagalan mitra hanya tampil di `status`."""
    return _references_for(topic.strip())


@session_router.get("/sessions/{sid}/references", response_model=ReferencesOut, summary="Ambil referensi siaran & materi mitra sesuai topic sesi")
def references(sid: str, user=Depends(current_user)):
    """Sesi siaran + materi terkait topic sesi. Selalu 200; kegagalan mitra hanya tampil di `status`."""
    return _references_for(load_own_session(sid, user)["topic"])


# --------------------------------------------------------------- aksi mitra (dibuka dari aplikasi)
# Semua selalu 200 dengan `status`, sama seperti /references: mitra mati tidak boleh tampil sebagai error aplikasi.

_detail_cache: OrderedDict[str, tuple[float, dict]] = OrderedDict()


def _partner_call(method: str, base_url: str, path: str, api_key: str, timeout: float, body: dict | None = None):
    headers = {"Accept": "application/json", "User-Agent": "SakitKepalaBelajar/1.0"}
    if api_key:
        headers["X-API-Key"] = api_key
    with httpx.Client(timeout=timeout, transport=_TRANSPORT) as client:
        return client.request(method, base_url.rstrip("/") + path, headers=headers, json=body)


def _cached(key: str, load: Callable[[], dict]) -> dict:
    """Hanya hasil `ok` yang disimpan; mitra mati = coba lagi lain kali."""
    now = time.monotonic()
    hit = _detail_cache.get(key)
    if hit and now - hit[0] < get_settings().partner_cache_ttl:
        return hit[1]
    result = load()
    if result.get("status") == "ok":
        _detail_cache[key] = (now, result)
        while len(_detail_cache) > 128:
            _detail_cache.popitem(last=False)
    return result




class ClassOut(BaseModel):
    status: str  # ok | not_found | unavailable | disabled
    detail: dict | None = None


@router.get("/partners/classes/{ref}", summary="Kelas video NobarIlmu beserta daftar video YouTube", response_model=ClassOut)
def partner_class(ref: str = Path(..., pattern=_REF.pattern), _user_id: int = Depends(token_user_id)):
    s = get_settings()
    if not s.partners_enabled or not s.siaran_base_url:
        return {"status": "disabled", "detail": None}

    def load() -> dict:
        try:
            resp = _partner_call("GET", s.siaran_base_url, s.siaran_detail_path.replace("{ref}", ref), s.siaran_api_key, s.partner_timeout)
            if resp.status_code == 404:
                return {"status": "not_found", "detail": None}
            resp.raise_for_status()
            detail = translate_class_detail(resp.json())
        except (httpx.HTTPError, ValueError):
            return {"status": "unavailable", "detail": None}
        return {"status": "ok", "detail": detail} if detail else {"status": "not_found", "detail": None}

    return _cached(f"class:{ref}", load)


class ClassListOut(BaseModel):
    status: str  # ok | empty | unavailable | disabled
    items: list[dict]


@router.get("/partners/classes", summary="Semua kelas video NobarIlmu (katalog)", response_model=ClassListOut)
def partner_classes(_user_id: int = Depends(token_user_id)):
    """Pintu masuk yang tidak bergantung pada topic sesi: pengguna bisa menjelajah semua kelas mini NobarIlmu."""
    s = get_settings()
    if not s.partners_enabled or not s.siaran_base_url:
        return {"status": "disabled", "items": []}

    def load() -> dict:
        try:
            resp = _partner_call("GET", s.siaran_base_url, s.siaran_list_path, s.siaran_api_key, s.partner_timeout)
            resp.raise_for_status()
            items = translate_live_sessions_all(resp.json())
        except (httpx.HTTPError, ValueError) as exc:
            log.warning("NobarIlmu katalog gagal: %r", exc)
            return {"status": "unavailable", "items": []}
        return {"status": "ok" if items else "empty", "items": items}

    result = _cached("classes", load)
    return result


class MaterialOut(BaseModel):
    status: str  # ok | not_found | unavailable | disabled
    material: dict | None = None


@router.get("/partners/materials/{ref}", summary="Materi LensAjar satu topik (dari hasil scan)", response_model=MaterialOut)
def partner_material(ref: str = Path(..., pattern=_REF.pattern), _user_id: int = Depends(token_user_id)):
    s = get_settings()
    if not s.partners_enabled or not s.materi_base_url:
        return {"status": "disabled", "material": None}
    template = s.materi_path.split("|")[0].strip()

    def load() -> dict:
        try:
            resp = _partner_call("GET", s.materi_base_url, template.replace("{topic_slug}", ref), s.materi_api_key, s.partner_slow_timeout)
            if resp.status_code == 404:
                return {"status": "not_found", "material": None}
            resp.raise_for_status()
            payload = resp.json()
        except (httpx.HTTPError, ValueError):
            return {"status": "unavailable", "material": None}
        items = translate_materials(payload)
        if not items:
            return {"status": "not_found", "material": None}
        material = {**items[0], "activity": _s(payload.get("activity"), 500) if isinstance(payload, dict) else ""}
        return {"status": "ok", "material": material}

    return _cached(f"material:{ref}", load)


_RETRY_DELAY = 0.8  # detik; diubah test
MAX_IMAGE_BASE64 = 4_500_000  # ~3 MB gambar, batas LensAjar


class ScanImageIn(BaseModel):
    image: str = Field(..., min_length=100, max_length=MAX_IMAGE_BASE64, description="JPEG/PNG base64 tanpa awalan data:")
    mime_type: Literal["image/jpeg", "image/png"] = "image/jpeg"


class ScanOut(BaseModel):
    status: str  # ok | not_recognized | unavailable | disabled
    object: dict | None = None
    topics: list[dict] = []


@router.post("/partners/scan-image", summary="Scan foto benda lewat LensAjar -> topik belajar", response_model=ScanOut)
def partner_scan_image(body: ScanImageIn, _user_id: int = Depends(token_user_id)):
    """Foto diteruskan ke LensAjar dan tidak disimpan di layanan kita."""
    s = get_settings()
    if not s.partners_enabled or not s.materi_base_url:
        return {"status": "disabled"}
    attempts = 3
    for attempt in range(1, attempts + 1):
        try:
            resp = _partner_call(
                "POST",
                s.materi_base_url,
                s.materi_scan_image_path,
                s.materi_api_key,
                max(s.partner_slow_timeout, 40.0),  # pengenalan foto (Gemini) lebih lama dari scan teks
                body={"image": body.image, "mimeType": body.mime_type},
            )
        except (httpx.ConnectError, httpx.RemoteProtocolError) as exc:  # gagal cepat: layak dicoba ulang
            log.warning("LensAjar scan-image percobaan %d/%d gagal: %r", attempt, attempts, exc)
            resp = None
        except httpx.HTTPError as exc:  # timeout: jangan diulang, pengguna sudah menunggu lama
            log.warning("LensAjar scan-image gagal: %r", exc)
            return {"status": "unavailable"}
        if resp is not None and resp.status_code < 500:
            break
        if resp is not None:
            log.warning("LensAjar scan-image percobaan %d/%d: HTTP %d", attempt, attempts, resp.status_code)
        if attempt < attempts:
            time.sleep(_RETRY_DELAY * attempt)
    else:
        return {"status": "unavailable"}

    if resp.status_code in (400, 404, 413, 422):  # foto tidak jelas / bukan benda yang dikenal
        log.info("LensAjar scan-image: HTTP %d (tidak dikenali)", resp.status_code)
        return {"status": "not_recognized"}
    try:
        resp.raise_for_status()
        result = translate_scan_result(resp.json())
    except (httpx.HTTPError, ValueError) as exc:
        log.warning("LensAjar scan-image: respons tidak bisa dibaca: %r", exc)
        return {"status": "unavailable"}
    if not result["topics"]:
        return {"status": "not_recognized", **result}
    return {"status": "ok", **result}
