"""Open Host Service (endpoint publik mitra) dan Anti-Corruption Layer (API mitra)."""
import json

import httpx

from app import acl

from .conftest import new_session, signup

KEY = {"X-API-Key": "key-siaran"}


def seed(client):
    h = signup(client, "owner@x.id")
    new_session(client, h, topic="Rekursi")  # topic dinormalkan ke huruf kecil
    return h


# ------------------------------------------------------------------ OHS / PL


def test_public_requires_valid_api_key(client):
    seed(client)
    assert client.get("/api/public/v1/qa?topic=rekursi").status_code == 401
    assert client.get("/api/public/v1/qa?topic=rekursi", headers={"X-API-Key": "salah"}).status_code == 401
    # JWT pengguna bukan pengganti API key
    h = signup(client, "lain@x.id")
    assert client.get("/api/public/v1/qa?topic=rekursi", headers=h).status_code == 401


def test_public_qa_published_language(client):
    seed(client)
    body = client.get("/api/public/v1/qa?topic=REKURSI", headers=KEY).json()
    assert body["contract_version"] == "1.0" and body["topic"] == "rekursi" and body["count"] == 2
    assert set(body["items"][0]) == {"question", "answer"}
    qs = client.get("/api/public/v1/questions?topic=rekursi", headers={"X-API-Key": "key-materi"}).json()
    assert qs["count"] == 2 and all(isinstance(q, str) for q in qs["questions"])
    topics = client.get("/api/public/v1/topics", headers=KEY).json()["topics"]
    assert {"topic": "rekursi", "count": 2} in topics


def test_public_does_not_leak_internal_data(client):
    seed(client)
    raw = client.get("/api/public/v1/qa?topic=rekursi", headers=KEY).text
    for secret in ("final_result", "[MOCK]", "owner@x.id", "faktorial"):
        assert secret not in raw


def test_public_unknown_topic_is_empty_not_error(client):
    body = client.get("/api/public/v1/qa?topic=tidak-ada", headers=KEY).json()
    assert body["count"] == 0 and body["items"] == []


def test_public_rate_limit_per_partner(client):
    seed(client)
    codes = [client.get("/api/public/v1/qa?topic=rekursi", headers=KEY).status_code for _ in range(7)]
    assert codes[:5] == [200] * 5 and codes[5:] == [429, 429]
    assert client.get("/api/public/v1/qa?topic=rekursi", headers={"X-API-Key": "key-materi"}).status_code == 200  # bucket terpisah


# ------------------------------------------------------------------ ACL


def test_translators_tolerate_partner_schema_variants():
    live = acl.translate_live_sessions(
        {"data": [{"judul": "Live Rekursi", "deskripsi": "Bahas rekursi", "tags": "cs, algoritma"}, {"x": 1}, "bukan dict"]}
    )
    assert live == [{"title": "Live Rekursi", "description": "Bahas rekursi", "tags": ["cs", "algoritma"]}]
    mats = acl.translate_materials([{"title": "Modul 1", "link": "javascript:alert(1)", "ringkasan": "ringkas"}])
    assert mats == [{"title": "Modul 1", "url": "", "summary": "ringkas", "key_points": []}]  # url non-http dibuang
    assert acl.translate_materials("sampah") == [] and acl.translate_live_sessions(None) == []


def test_references_disabled_by_default(client):
    h = seed(client)
    sid = client.get("/api/sessions", headers=h).json()[0]["session_id"]
    body = client.get(f"/api/sessions/{sid}/references", headers=h).json()
    assert body["live_sessions"]["status"] == "disabled" and body["materials"]["status"] == "disabled"


def _enable_partners(env, handler, ttl="300"):
    from app.config import get_settings

    env.setenv("PARTNERS_ENABLED", "true")
    env.setenv("PARTNER_CACHE_TTL", ttl)
    env.setenv("PARTNER_SIARAN_BASE_URL", "https://siaran.test/api")
    env.setenv("PARTNER_SIARAN_API_KEY", "k-siaran")
    env.setenv("PARTNER_MATERI_BASE_URL", "https://materi.test/api")
    get_settings.cache_clear()
    acl.reset_clients()
    acl._TRANSPORT = httpx.MockTransport(handler)


def test_references_merge_partner_data_by_topic(client, env):
    h = seed(client)
    sid = client.get("/api/sessions", headers=h).json()[0]["session_id"]
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((request.url.host, request.url.params.get("topic"), request.headers.get("X-API-Key")))
        if request.url.host == "siaran.test":
            return httpx.Response(200, json={"items": [{"title": "Live Rekursi", "tags": ["cs"]}]})
        return httpx.Response(200, json=[])

    _enable_partners(env, handler)
    body = client.get(f"/api/sessions/{sid}/references", headers=h).json()
    assert body["live_sessions"] == {"status": "ok", "items": [{"title": "Live Rekursi", "description": "", "tags": ["cs"]}]}
    assert body["materials"] == {"status": "empty", "items": []}
    assert ("siaran.test", "rekursi", "k-siaran") in seen


def test_partner_down_does_not_break_core(client, env):
    h = seed(client)
    sid = client.get("/api/sessions", headers=h).json()[0]["session_id"]

    def handler(request):
        raise httpx.ConnectError("mitra mati")

    _enable_partners(env, handler)
    r = client.get(f"/api/sessions/{sid}/references", headers=h)
    assert r.status_code == 200
    assert r.json()["live_sessions"]["status"] == "unavailable"
    assert client.get(f"/api/sessions/{sid}", headers=h).status_code == 200  # inti tetap jalan


def test_partner_error_serves_stale_cache(client, env):
    h = seed(client)
    sid = client.get("/api/sessions", headers=h).json()[0]["session_id"]
    state = {"up": True}

    def handler(request):
        if state["up"]:
            return httpx.Response(200, json=[{"title": "Live Rekursi"}])
        return httpx.Response(500)

    _enable_partners(env, handler, ttl="0")  # ttl 0 = selalu coba segar dulu
    assert client.get(f"/api/sessions/{sid}/references", headers=h).json()["live_sessions"]["status"] == "ok"
    state["up"] = False
    stale = client.get(f"/api/sessions/{sid}/references", headers=h).json()["live_sessions"]
    assert stale["status"] == "stale" and stale["items"][0]["title"] == "Live Rekursi"


LENSAJAR_FOTOSINTESIS = {
    "id": "fotosintesis",
    "title": "Fotosintesis",
    "subject": "Biologi",
    "summary": "Daun menangkap cahaya matahari dengan klorofil.",
    "keyPoints": ["Klorofil = zat hijau daun penangkap cahaya.", "Hasil: glukosa dan oksigen."],
    "quiz": [{"q": "Zat hijau daun disebut", "options": ["Klorofil", "Glukosa"], "answer": 0}],
    "resources": [{"title": "Wikipedia: Fotosintesis", "url": "https://id.wikipedia.org/w/index.php?search=Fotosintesis"}],
}


def test_translate_lensajar_single_content_object():
    assert acl.translate_materials(LENSAJAR_FOTOSINTESIS) == [
        {
            "title": "Fotosintesis",
            "url": "https://id.wikipedia.org/w/index.php?search=Fotosintesis",
            "summary": "Daun menangkap cahaya matahari dengan klorofil.",
            "key_points": ["Klorofil = zat hijau daun penangkap cahaya.", "Hasil: glukosa dan oksigen."],
        }
    ]
    assert acl.translate_materials({"error": "Konten belum tersedia"}) == []


def test_topic_slug():
    assert acl.topic_slug("Gaya Gravitasi") == "gaya-gravitasi"
    assert acl.topic_slug("  Pecahan & Desimal ") == "pecahan-desimal"
    assert acl.topic_slug("Fotosíntesis!") == "fotosintesis"


def test_references_lensajar_content_by_topic_slug(client, env):
    h = signup(client, "lens@x.id")
    sid = new_session(client, h, topic="Fotosintesis", question="Bagaimana daun membuat makanan?").json()["session_id"]
    other = new_session(client, h, topic="Rekursi Lanjut", question="Apa itu rekursi ekor?").json()["session_id"]
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((request.url.path, request.headers.get("X-API-Key")))
        if request.url.path == "/api/content/fotosintesis":
            return httpx.Response(200, json=LENSAJAR_FOTOSINTESIS)
        return httpx.Response(404, json={"error": "Konten belum tersedia"})

    _enable_partners(env, handler)
    env.setenv("PARTNER_MATERI_PATH", "/content/{topic_slug}")
    env.setenv("PARTNER_MATERI_API_KEY", "lensajar-demo-key")
    from app.config import get_settings

    get_settings.cache_clear()
    acl.reset_clients()

    mats = client.get(f"/api/sessions/{sid}/references", headers=h).json()["materials"]
    assert mats["status"] == "ok" and mats["items"][0]["title"] == "Fotosintesis"
    # topik yang tidak dikenal mitra = kosong (bukan "unavailable")
    assert client.get(f"/api/sessions/{other}/references", headers=h).json()["materials"] == {"status": "empty", "items": []}
    assert ("/api/content/fotosintesis", "lensajar-demo-key") in seen
    assert ("/api/content/rekursi-lanjut", "lensajar-demo-key") in seen


NOBAR_CLASSES = {
    "data": [
        {
            "id": 3,
            "slug": "siaga-banjir",
            "title": "Siaga Banjir",
            "category": "Lingkungan",
            "tags": ["banjir", "bencana", "mitigasi"],
            "videoCount": 3,
            "totalDurationSec": 580,
            "thumbnailUrl": "https://i.ytimg.com/vi/x/hqdefault.jpg",
        }
    ]
}


def test_translate_nobarilmu_class_builds_description():
    assert acl.translate_live_sessions(NOBAR_CLASSES) == [
        {
            "title": "Siaga Banjir",
            "description": "Lingkungan · 3 video · 10 menit",
            "tags": ["banjir", "bencana", "mitigasi"],
            "ref": "siaga-banjir",
        }
    ]


def test_topic_keywords():
    assert acl.topic_keywords("Mitigasi Bencana Banjir") == ["mitigasi", "bencana", "banjir"]
    assert acl.topic_keywords("Cara kerja dari AI") == ["kerja"]


def _configure(env, handler, **values):
    from app.config import get_settings

    env.setenv("PARTNERS_ENABLED", "true")
    for key, value in values.items():
        env.setenv(key, value)
    get_settings.cache_clear()
    acl.reset_clients()
    acl._TRANSPORT = httpx.MockTransport(handler)


def test_references_nobarilmu_search_by_title_then_keyword_tags(client, env):
    h = signup(client, "nobar@x.id")
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((str(request.url), request.headers.get("X-API-Key")))
        if request.url.params.get("tag") == "banjir":
            return httpx.Response(200, json=NOBAR_CLASSES)
        return httpx.Response(200, json={"data": []})

    _configure(
        env,
        handler,
        PARTNER_SIARAN_BASE_URL="https://nobar.test/api",
        PARTNER_SIARAN_PATH="/classes?q={topic}|/classes?tag={keyword}",
        PARTNER_SIARAN_API_KEY="nbi_test",
    )
    body = client.get("/api/references", params={"topic": "Mitigasi Banjir"}, headers=h).json()
    assert body["live_sessions"]["status"] == "ok"
    assert [i["title"] for i in body["live_sessions"]["items"]] == ["Siaga Banjir"]  # tidak duplikat
    urls = [u for u, _ in seen]
    assert urls == [
        "https://nobar.test/api/classes?q=Mitigasi%20Banjir",
        "https://nobar.test/api/classes?tag=mitigasi",
        "https://nobar.test/api/classes?tag=banjir",
    ]
    assert all(key == "nbi_test" for _, key in seen)


def test_references_nobarilmu_down_stops_early(client, env):
    h = signup(client, "nobar2@x.id")
    acl._RETRY_DELAY = 0
    calls = []

    def handler(request):
        calls.append(request.url)
        raise httpx.ConnectError("mati")

    _configure(
        env,
        handler,
        PARTNER_SIARAN_BASE_URL="https://nobar.test/api",
        PARTNER_SIARAN_PATH="/classes?q={topic}|/classes?tag={keyword}",
    )
    body = client.get("/api/references", params={"topic": "Mitigasi Banjir"}, headers=h).json()
    assert body["live_sessions"] == {"status": "unavailable", "items": []}
    assert len(calls) == 2  # satu kali coba ulang, lalu berhenti (tidak lanjut ke URL keyword lain)


LENSAJAR_SCAN = {
    "object": "Gaya Gravitasi",
    "candidate_topics": [
        {"id": "ai-gaya-gravitasi-buah-jatuh", "topic": "Mengapa Buah Jatuh", "reason": "Bumi menarik benda."},
        {"id": "ai-gaya-gravitasi-massa", "topic": "Berat dan Massa", "reason": "Berat bergantung gravitasi."},
    ],
}


def _lensajar_env(env, handler):
    _configure(
        env,
        handler,
        PARTNER_MATERI_BASE_URL="https://lens.test/api",
        PARTNER_MATERI_PATH="/content/{topic_slug}",
        PARTNER_MATERI_SCAN_PATH="/scan",
        PARTNER_MATERI_API_KEY="lensajar-demo-key",
    )


def test_references_lensajar_scan_fallback_for_unknown_slug(client, env):
    h = signup(client, "scan@x.id")
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((request.method, request.url.path))
        if request.method == "POST" and request.url.path == "/api/scan":
            assert request.read() == b'{"object":"Gaya Gravitasi"}'
            return httpx.Response(200, json=LENSAJAR_SCAN)
        if request.url.path == "/api/content/ai-gaya-gravitasi-buah-jatuh":
            return httpx.Response(200, json={"title": "Mengapa Buah Jatuh", "summary": "Lengkap", "keyPoints": ["A"]})
        return httpx.Response(404, json={"error": "Konten belum tersedia"})

    _lensajar_env(env, handler)
    mats = client.get("/api/references", params={"topic": "Gaya Gravitasi"}, headers=h).json()["materials"]
    assert mats["status"] == "ok"
    assert mats["items"] == [
        {"title": "Mengapa Buah Jatuh", "url": "", "summary": "Lengkap", "key_points": ["A"]},
        {"title": "Berat dan Massa", "url": "", "summary": "Berat bergantung gravitasi.", "key_points": []},
    ]
    assert seen == [
        ("GET", "/api/content/gaya-gravitasi"),
        ("POST", "/api/scan"),
        ("GET", "/api/content/ai-gaya-gravitasi-buah-jatuh"),
    ]


def test_references_lensajar_direct_hit_skips_scan(client, env):
    h = signup(client, "scan2@x.id")
    seen = []

    def handler(request):
        seen.append(request.method)
        return httpx.Response(200, json=LENSAJAR_FOTOSINTESIS)

    _lensajar_env(env, handler)
    mats = client.get("/api/references", params={"topic": "Fotosintesis"}, headers=h).json()["materials"]
    assert mats["status"] == "ok" and seen == ["GET"]


def test_references_lensajar_scan_error_is_unavailable_and_enrich_error_is_ignored(client, env):
    h = signup(client, "scan3@x.id")
    state = {"scan": 500}

    def handler(request):
        if request.method == "POST":
            if state["scan"] == 500:
                return httpx.Response(500, json={"error": "Unexpected token"})
            return httpx.Response(200, json=LENSAJAR_SCAN)
        if "ai-" in request.url.path:
            raise httpx.ReadTimeout("lama")
        return httpx.Response(404)

    _lensajar_env(env, handler)
    env.setenv("PARTNER_CACHE_TTL", "0")
    from app.config import get_settings

    get_settings.cache_clear()
    acl.reset_clients()
    first = client.get("/api/references", params={"topic": "Gaya Gravitasi"}, headers=h).json()["materials"]
    assert first == {"status": "unavailable", "items": []}
    state["scan"] = 200
    second = client.get("/api/references", params={"topic": "Gaya Gravitasi"}, headers=h).json()["materials"]
    assert second["status"] == "ok" and second["items"][0]["summary"] == "Bumi menarik benda."


NOBAR_DETAIL = {
    "data": {
        "slug": "siaga-banjir",
        "title": "Siaga Banjir",
        "description": "Penyebab banjir dan apa yang dilakukan.",
        "category": "Lingkungan",
        "tags": ["banjir"],
        "videoCount": 2,
        "totalDurationSec": 354,
        "videos": [
            {"youtubeId": "sJsC6zQCfNI", "title": "Edukasi Bencana: Banjir", "durationSec": 122, "status": "disetujui",
             "thumbnailUrl": "https://i.ytimg.com/vi/sJsC6zQCfNI/hqdefault.jpg"},
            {"youtubeId": "bukan id valid!", "title": "Dibuang"},
            {"youtubeId": "AAAAAAAAAAA", "title": "Masih menunggu kurator", "status": "menunggu"},
            {"youtubeId": "1B0agZyoPc0", "title": "Sahabat Siaga", "durationSec": 232, "thumbnailUrl": "javascript:x"},
        ],
    }
}


def test_translate_live_sessions_keeps_safe_ref_only():
    items = acl.translate_live_sessions({"data": [{"title": "A", "slug": "siaga-banjir"}, {"title": "B", "slug": "../x"}]})
    assert items[0]["ref"] == "siaga-banjir" and "ref" not in items[1]


def test_partner_class_detail_lists_playable_videos(client, env):
    h = signup(client, "kelas@x.id")
    calls = []

    def handler(request):
        calls.append((request.url.path, request.headers.get("X-API-Key")))
        if request.url.path == "/api/classes/siaga-banjir":
            return httpx.Response(200, json=NOBAR_DETAIL)
        return httpx.Response(404, json={"error": {"code": "NOT_FOUND"}})

    _configure(env, handler, PARTNER_SIARAN_BASE_URL="https://nobar.test/api", PARTNER_SIARAN_API_KEY="nbi_test")
    body = client.get("/api/partners/classes/siaga-banjir", headers=h).json()
    assert body["status"] == "ok"
    assert body["detail"]["summary"] == "Lingkungan · 2 video · 6 menit"
    assert body["detail"]["videos"] == [
        {"title": "Edukasi Bencana: Banjir", "duration_sec": 122,
         "thumbnail_url": "https://i.ytimg.com/vi/sJsC6zQCfNI/hqdefault.jpg",
         "watch_url": "https://www.youtube.com/watch?v=sJsC6zQCfNI"},
        {"title": "Sahabat Siaga", "duration_sec": 232, "thumbnail_url": "",
         "watch_url": "https://www.youtube.com/watch?v=1B0agZyoPc0"},
    ]
    client.get("/api/partners/classes/siaga-banjir", headers=h)  # dari cache
    assert calls == [("/api/classes/siaga-banjir", "nbi_test")]
    assert client.get("/api/partners/classes/tidak-ada", headers=h).json() == {"status": "not_found", "detail": None}
    assert client.get("/api/partners/classes/siaga-banjir").status_code == 401  # wajib login


def test_partner_class_disabled_and_down(client, env):
    h = signup(client, "kelas2@x.id")
    assert client.get("/api/partners/classes/a", headers=h).json()["status"] == "disabled"

    def handler(request):
        raise httpx.ConnectError("mati")

    _configure(env, handler, PARTNER_SIARAN_BASE_URL="https://nobar.test/api")
    assert client.get("/api/partners/classes/a", headers=h).json() == {"status": "unavailable", "detail": None}


LENS_SCAN_IMAGE = {
    "object": "Daun",
    "detected": {"id": "daun", "name": "Daun", "emoji": "🍃"},
    "confidence": 0.9,
    "candidate_topics": [
        {"id": "fotosintesis", "topic": "Fotosintesis", "subject": "Biologi", "level": "SD", "minutes": 6,
         "reason": "Materi inti"},
        {"id": "../rusak", "topic": "Dibuang"},
    ],
}

FAKE_IMAGE = "A" * 200


def test_partner_scan_image_forwards_photo_and_translates(client, env):
    h = signup(client, "foto@x.id")
    sent = {}

    def handler(request):
        sent["path"], sent["body"] = request.url.path, json.loads(request.read())
        sent["key"] = request.headers.get("X-API-Key")
        return httpx.Response(200, json=LENS_SCAN_IMAGE)

    _lensajar_env(env, handler)
    body = client.post("/api/partners/scan-image", json={"image": FAKE_IMAGE}, headers=h).json()
    assert sent == {"path": "/api/scan/image", "body": {"image": FAKE_IMAGE, "mimeType": "image/jpeg"}, "key": "lensajar-demo-key"}
    assert body == {
        "status": "ok",
        "object": {"name": "Daun", "emoji": "🍃"},
        "topics": [{"ref": "fotosintesis", "title": "Fotosintesis", "subject": "Biologi", "level": "SD",
                    "minutes": 6, "reason": "Materi inti"}],
    }


def test_partner_scan_image_unclear_photo_and_partner_errors(client, env):
    h = signup(client, "foto2@x.id")
    state = {"code": 422, "calls": 0}

    def handler(request):
        state["calls"] += 1
        return httpx.Response(state["code"], json={"error": "x"})

    _lensajar_env(env, handler)
    post = lambda: client.post("/api/partners/scan-image", json={"image": FAKE_IMAGE}, headers=h).json()["status"]  # noqa: E731
    assert post() == "not_recognized"
    acl._RETRY_DELAY = 0
    state["code"], state["calls"] = 503, 0
    assert post() == "unavailable" and state["calls"] == 3  # 502/503 sesaat dicoba ulang
    assert client.post("/api/partners/scan-image", json={"image": "pendek"}, headers=h).status_code == 422
    assert client.post("/api/partners/scan-image", json={"image": FAKE_IMAGE, "mime_type": "image/gif"}, headers=h).status_code == 422


def test_partner_material_by_ref(client, env):
    h = signup(client, "materi@x.id")

    def handler(request):
        if request.url.path == "/api/content/fotosintesis":
            return httpx.Response(200, json={**LENSAJAR_FOTOSINTESIS, "activity": "Tutup daun dengan foil."})
        return httpx.Response(404)

    _lensajar_env(env, handler)
    body = client.get("/api/partners/materials/fotosintesis", headers=h).json()
    assert body["status"] == "ok"
    assert body["material"]["key_points"][0].startswith("Klorofil") and body["material"]["activity"] == "Tutup daun dengan foil."
    assert client.get("/api/partners/materials/tidak-ada", headers=h).json()["status"] == "not_found"


def test_partner_scan_image_recovers_from_transient_502(client, env):
    h = signup(client, "foto3@x.id")
    acl._RETRY_DELAY = 0
    replies = [httpx.Response(502), "connect", httpx.Response(200, json=LENS_SCAN_IMAGE)]

    def handler(request):
        reply = replies.pop(0)
        if reply == "connect":
            raise httpx.ConnectError("putus")
        return reply

    _lensajar_env(env, handler)
    body = client.post("/api/partners/scan-image", json={"image": FAKE_IMAGE}, headers=h).json()
    assert body["status"] == "ok" and body["object"]["name"] == "Daun" and replies == []


def test_partner_scan_image_timeout_is_not_retried(client, env):
    h = signup(client, "foto4@x.id")
    calls = []

    def handler(request):
        calls.append(1)
        raise httpx.ReadTimeout("lama")

    _lensajar_env(env, handler)
    assert client.post("/api/partners/scan-image", json={"image": FAKE_IMAGE}, headers=h).json()["status"] == "unavailable"
    assert len(calls) == 1


def test_partner_class_catalog(client, env):
    h = signup(client, "katalog@x.id")
    assert client.get("/api/partners/classes", headers=h).json() == {"status": "disabled", "items": []}
    many = {"data": [{"title": f"Kelas {i}", "slug": f"kelas-{i}", "category": "Sains"} for i in range(8)]}

    def handler(request):
        assert request.url.path == "/api/classes" and not request.url.query
        return httpx.Response(200, json=many)

    _configure(env, handler, PARTNER_SIARAN_BASE_URL="https://nobar.test/api")
    body = client.get("/api/partners/classes", headers=h).json()
    assert body["status"] == "ok" and len(body["items"]) == 8  # katalog tidak dibatasi 5
    assert body["items"][0] == {"title": "Kelas 0", "description": "Sains", "tags": [], "ref": "kelas-0"}


def test_references_retry_transient_partner_error_once(client, env):
    """LensAjar /scan kadang 500 sesaat: dicoba ulang sekali, lalu berhasil."""
    h = signup(client, "retry@x.id")
    acl._RETRY_DELAY = 0
    calls = []

    def handler(request):
        calls.append((request.method, request.url.path))
        if request.method == "POST":
            return httpx.Response(500) if calls.count(("POST", "/api/scan")) == 1 else httpx.Response(200, json=LENSAJAR_SCAN)
        if calls.count(("GET", "/api/content/gaya-gravitasi")) == 1 and request.url.path == "/api/content/gaya-gravitasi":
            raise httpx.ConnectError("putus")
        return httpx.Response(404)

    _lensajar_env(env, handler)
    mats = client.get("/api/references", params={"topic": "Gaya Gravitasi"}, headers=h).json()["materials"]
    assert mats["status"] == "ok"
    assert calls.count(("GET", "/api/content/gaya-gravitasi")) == 2
    assert calls.count(("POST", "/api/scan")) == 2


def test_references_partner_timeout_is_not_retried(client, env):
    h = signup(client, "retry2@x.id")
    calls = []

    def handler(request):
        calls.append(1)
        raise httpx.ReadTimeout("lama")

    _lensajar_env(env, handler)
    env.setenv("PARTNER_MATERI_SCAN_PATH", "")
    from app.config import get_settings

    get_settings.cache_clear()
    acl.reset_clients()
    mats = client.get("/api/references", params={"topic": "Fotosintesis"}, headers=h).json()["materials"]
    assert mats == {"status": "unavailable", "items": []} and len(calls) == 1
