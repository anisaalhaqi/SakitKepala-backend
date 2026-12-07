"""Layanan integrasi (SERVICE_MODE=integration): hanya ACL + health, tanpa database, di luar STB."""
import importlib

import httpx
import pytest
from fastapi.testclient import TestClient

from app import acl

from .conftest import new_session, signup
from .test_public_and_acl import LENSAJAR_FOTOSINTESIS, _enable_partners


def _lensajar(request: httpx.Request) -> httpx.Response:
    if request.url.path == "/api/content/fotosintesis":
        return httpx.Response(200, json=LENSAJAR_FOTOSINTESIS)
    return httpx.Response(404, json={"error": "Konten belum tersedia"})


def _use_lensajar(env):
    from app.config import get_settings

    _enable_partners(env, _lensajar)
    env.setenv("PARTNER_SIARAN_BASE_URL", "")
    env.setenv("PARTNER_MATERI_PATH", "/content/{topic_slug}")
    get_settings.cache_clear()
    acl.reset_clients()


def test_references_by_topic_on_core_service(client, env):
    h = signup(client)
    _use_lensajar(env)
    body = client.get("/api/references", params={"topic": "Fotosintesis"}, headers=h).json()
    assert body["topic"] == "Fotosintesis"
    assert body["materials"]["status"] == "ok" and body["materials"]["items"][0]["title"] == "Fotosintesis"
    assert body["live_sessions"]["status"] == "disabled"
    assert client.get("/api/references", params={"topic": "Fotosintesis"}).status_code == 401


@pytest.fixture()
def integration_client(env, tmp_path):
    env.setenv("SERVICE_MODE", "integration")
    env.setenv("DB_PATH", str(tmp_path / "tidak-dipakai" / "app.db"))  # folder tidak ada: DB tidak boleh disentuh
    _use_lensajar(env)
    import app.main as main

    main = importlib.reload(main)
    with TestClient(main.app) as c:
        yield c
    env.setenv("SERVICE_MODE", "core")
    importlib.reload(main)


def test_integration_mode_serves_only_acl_without_database(integration_client):
    from app.security import create_token

    h = {"Authorization": f"Bearer {create_token(42)}"}  # token dari microservice (JWT_SECRET sama)
    assert integration_client.get("/api/health").json()["service"] == "SakitKepala-integration"
    body = integration_client.get("/api/references", params={"topic": "Fotosintesis"}, headers=h).json()
    assert body["materials"]["items"][0]["key_points"]
    assert integration_client.get("/api/references", params={"topic": "rekursi"}, headers=h).json()["materials"]["status"] == "empty"
    # rute inti tidak dipasang
    assert integration_client.post("/api/auth/login", json={"email": "a@x.id", "password": "Rahasia123"}).status_code == 404
    assert integration_client.get("/api/sessions", headers=h).status_code == 404


def test_integration_mode_rejects_bad_token(integration_client):
    r = integration_client.get("/api/references", params={"topic": "Fotosintesis"}, headers={"Authorization": "Bearer palsu"})
    assert r.status_code == 401


def test_session_references_still_work(client, env):
    h = signup(client, "lama@x.id")
    sid = new_session(client, h, topic="Fotosintesis", question="Bagaimana daun membuat makanan?").json()["session_id"]
    _use_lensajar(env)
    assert client.get(f"/api/sessions/{sid}/references", headers=h).json()["materials"]["status"] == "ok"
