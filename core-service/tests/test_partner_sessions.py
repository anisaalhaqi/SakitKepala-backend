"""Sesi belajar yang dimulai kelompok mitra lewat /api/public/v1/sessions (X-API-Key)."""
from app import ai_client, public_api

from .conftest import FAIL_TEXT, PASS_TEXT, signup

SIARAN = {"X-API-Key": "key-siaran"}
MATERI = {"X-API-Key": "key-materi"}
URL = "/api/public/v1/sessions"


def start(client, headers=SIARAN, ext="u-1", topic="Rekursi", question="Bagaimana cara kerja fungsi rekursif?"):
    return client.post(URL, json={"external_user_id": ext, "topic": topic, "question": question}, headers=headers)


def test_requires_api_key_not_jwt(client):
    assert start(client, headers={}).status_code == 401
    assert start(client, headers={"X-API-Key": "salah"}).status_code == 401
    assert start(client, headers=signup(client)).status_code == 401  # JWT pengguna bukan pengganti


def test_new_partner_session_is_locked(client):
    r = start(client)
    assert r.status_code == 201
    body = r.json()
    assert body["contract_version"] == "1.0" and body["external_user_id"] == "u-1"
    assert body["topic"] == "rekursi" and body["status"] == "LOCKED"
    assert body["final_result"] is None and body["attempts_left"] == 3
    assert "Penjelasan tentang rekursi" in body["explanation"]
    assert body["quota"] == {"user_limit": 5, "user_remaining": 4}
    assert "[MOCK]" not in r.text
    got = client.get(f"{URL}/{body['session_id']}?external_user_id=u-1", headers=SIARAN).json()
    assert got["status"] == "LOCKED" and got["final_result"] is None and got["quota"] is None


def test_checkpoint_unlocks_final_result(client):
    sid = start(client).json()["session_id"]
    r = client.post(f"{URL}/{sid}/checkpoint", json={"external_user_id": "u-1", "summary": PASS_TEXT}, headers=SIARAN)
    body = r.json()
    assert r.status_code == 200 and body["passed"] is True and body["status"] == "UNLOCKED"
    assert body["final_result"].startswith("[MOCK]")
    got = client.get(f"{URL}/{sid}?external_user_id=u-1", headers=SIARAN).json()
    assert got["status"] == "UNLOCKED" and got["final_result"]
    again = client.post(f"{URL}/{sid}/checkpoint", json={"external_user_id": "u-1", "summary": PASS_TEXT}, headers=SIARAN)
    assert again.status_code == 409 and again.json()["detail"]["code"] == "ALREADY_UNLOCKED"


def test_failed_attempts_lock_for_good(client):
    sid = start(client).json()["session_id"]
    left = []
    for _ in range(3):
        r = client.post(f"{URL}/{sid}/checkpoint", json={"external_user_id": "u-1", "summary": FAIL_TEXT}, headers=SIARAN).json()
        assert r["passed"] is False and r["final_result"] is None
        left.append(r["attempts_left"])
    assert left == [2, 1, 0] and r["locked_final"] is True
    public_api.limiter.reset()
    r4 = client.post(f"{URL}/{sid}/checkpoint", json={"external_user_id": "u-1", "summary": PASS_TEXT}, headers=SIARAN)
    assert r4.status_code == 409 and r4.json()["detail"]["code"] == "ATTEMPTS_EXHAUSTED"


def test_sessions_isolated_per_external_user_and_partner(client):
    sid = start(client, ext="u-1").json()["session_id"]
    # pengguna lain di mitra yang sama
    assert client.get(f"{URL}/{sid}?external_user_id=u-2", headers=SIARAN).status_code == 404
    # external_user_id sama tapi mitra lain
    assert client.get(f"{URL}/{sid}?external_user_id=u-1", headers=MATERI).status_code == 404
    r = client.post(f"{URL}/{sid}/checkpoint", json={"external_user_id": "u-1", "summary": PASS_TEXT}, headers=MATERI)
    assert r.status_code == 404
    # riwayat hanya milik pengguna mitra tsb.
    listing = client.get(f"{URL}?external_user_id=u-1", headers=SIARAN).json()
    assert [s["session_id"] for s in listing["sessions"]] == [sid]
    assert client.get(f"{URL}?external_user_id=u-1", headers=MATERI).json()["sessions"] == []


def test_partner_users_cannot_reach_app_users_sessions(client):
    h = signup(client, "owner@x.id")
    sid = client.post("/api/sessions", json={"topic": "rekursi", "question": "Apa itu rekursi?"}, headers=h).json()["session_id"]
    assert client.get(f"{URL}/{sid}?external_user_id=owner@x.id", headers=SIARAN).status_code == 404
    start(client, ext="owner@x.id")  # akun bayangan dibuat
    assert client.get(f"{URL}/{sid}?external_user_id=owner@x.id", headers=SIARAN).status_code == 404


def test_shadow_account_cannot_login(client):
    start(client, ext="u-1")
    r = client.post("/api/auth/login", json={"email": "partner:siaran:u-1", "password": "apa-saja-123"})
    assert r.status_code == 422  # bukan format email -> tidak pernah bisa login


def test_invalid_external_user_id_rejected(client):
    assert start(client, ext="").status_code == 422
    assert start(client, ext="ada spasi").status_code == 422
    assert start(client, ext="x" * 65).status_code == 422


def test_per_user_quota_applies(client, env):
    env.setenv("PARTNER_RATE_PER_MIN", "100")
    from app.config import get_settings

    get_settings.cache_clear()
    for _ in range(5):
        assert start(client, ext="u-1").status_code == 201
    r = start(client, ext="u-1")
    assert r.status_code == 429 and r.json()["detail"]["code"] == "QUOTA_EXCEEDED"
    assert start(client, ext="u-2").status_code == 201  # pengguna mitra lain masih punya kuota


def test_partner_daily_quota_caps_ai_cost(client, env):
    env.setenv("PARTNER_DAILY_QUOTA", "2")
    from app.config import get_settings

    get_settings.cache_clear()
    assert start(client, ext="a").status_code == 201
    assert start(client, ext="b").status_code == 201
    r = start(client, ext="c")  # external_user_id baru tidak membuka kuota baru
    assert r.status_code == 429 and r.json()["detail"]["code"] == "PARTNER_QUOTA_EXCEEDED"
    assert start(client, headers=MATERI, ext="c").status_code == 201  # kuota terpisah per mitra


def test_ai_failure_does_not_consume_quota(client, env):
    env.setenv("PARTNER_DAILY_QUOTA", "1")
    from app.config import get_settings

    get_settings.cache_clear()
    real = ai_client.generate

    def boom(*a, **k):
        raise ai_client.AiError("down")

    env.setattr(ai_client, "generate", boom)
    assert start(client).status_code == 503
    env.setattr(ai_client, "generate", real)
    assert start(client).status_code == 201  # kuota mitra & pengguna masih utuh
