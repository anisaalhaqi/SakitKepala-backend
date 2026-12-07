"""Penyedia AI http: status sementara (429/5xx) dicoba ulang, kesalahan lain langsung gagal."""
import httpx
import pytest

from app import ai_client


@pytest.fixture()
def http_ai(env):
    env.setenv("AI_PROVIDER", "http")
    env.setenv("AI_API_URL", "https://ai.example/v1/chat/completions")
    env.setenv("AI_API_KEY", "kunci-uji")
    env.setenv("AI_MODEL", "model-uji")
    from app.config import get_settings

    get_settings.cache_clear()
    env.setattr(ai_client.time, "sleep", lambda _s: None)
    return env


def _fake_post(monkeypatch, statuses):
    calls = []

    def post(url, **kwargs):
        calls.append(url)
        code = statuses[min(len(calls), len(statuses)) - 1]
        body = {"choices": [{"message": {"content": "isi"}}]} if code == 200 else {"error": "x"}
        return httpx.Response(code, json=body, request=httpx.Request("POST", url))

    monkeypatch.setattr(ai_client.httpx, "post", post)
    return calls


def test_status_sementara_dicoba_ulang_lalu_berhasil(http_ai):
    calls = _fake_post(http_ai, [503, 429, 200])
    assert ai_client._chat([{"role": "user", "content": "halo"}]) == "isi"
    assert len(calls) == 3


def test_menyerah_setelah_batas_coba_ulang(http_ai):
    calls = _fake_post(http_ai, [503])
    with pytest.raises(ai_client.AiError):
        ai_client._chat([{"role": "user", "content": "halo"}])
    assert len(calls) == 3


def test_kunci_salah_tidak_dicoba_ulang(http_ai):
    calls = _fake_post(http_ai, [400])
    with pytest.raises(ai_client.AiError):
        ai_client._chat([{"role": "user", "content": "halo"}])
    assert len(calls) == 1
