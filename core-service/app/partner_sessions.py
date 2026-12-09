"""Sesi belajar untuk kelompok mitra (OHS/PL): sistem lain memulai sesi dengan pertanyaan bebas.

Alurnya sama persis dengan aplikasi pengguna: penjelasan terbuka, `final_result` ditahan (LOCKED) sampai
pengguna mitra lolos logic checkpoint. Mitra tidak pernah bisa mengambil hasil akhir lebih awal.

Pengguna di sisi mitra diidentifikasi dengan `external_user_id` (ID di sistem mereka). Tiap pasangan
(mitra, external_user_id) dipetakan ke satu baris `users` internal tanpa password yang bisa dipakai login,
jadi kuota per pengguna, batas percobaan, dan proof-of-learning berlaku apa adanya. Mitra A tidak bisa
melihat sesi milik mitra B walau memakai external_user_id yang sama.
"""
from __future__ import annotations

import secrets
import sqlite3
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, StringConstraints

from . import db
from .public_api import CONTRACT_VERSION, partner
from .validation import Question, Summary, Topic, attempts_left, load_own_session, start_session, submit_checkpoint

router = APIRouter(prefix="/api/public/v1", tags=["Sesi belajar untuk mitra (OHS/PL)"])

EXT_ID_PATTERN = r"^[A-Za-z0-9._:@-]{1,64}$"
ExternalUserId = Annotated[str, StringConstraints(strip_whitespace=True, pattern=EXT_ID_PATTERN)]
_EXT_ID_DESC = "ID pengguna di sistem mitra (1-64 karakter: huruf, angka, . _ : @ -)"


class PartnerSessionCreate(BaseModel):
    external_user_id: ExternalUserId
    topic: Topic
    question: Question


class PartnerCheckpointIn(BaseModel):
    external_user_id: ExternalUserId
    summary: Summary


class PartnerQuota(BaseModel):
    user_limit: int  # sesi per external_user_id per hari (WIB)
    user_remaining: int


class PartnerSessionOut(BaseModel):
    contract_version: str = CONTRACT_VERSION
    session_id: str
    external_user_id: str
    topic: str
    question: str
    status: str
    explanation: str
    attempts_left: int
    final_result: str | None = None  # hanya terisi bila UNLOCKED
    created_at: str
    quota: PartnerQuota | None = None  # hanya pada respons pembuatan sesi


class PartnerSessionSummary(BaseModel):
    session_id: str
    topic: str
    status: str
    attempts_left: int
    created_at: str


class PartnerSessionListOut(BaseModel):
    contract_version: str = CONTRACT_VERSION
    external_user_id: str
    sessions: list[PartnerSessionSummary]


class PartnerCheckpointOut(BaseModel):
    contract_version: str = CONTRACT_VERSION
    passed: bool
    status: str
    attempts_left: int
    locked_final: bool  # True = percobaan habis, hasil tetap terkunci
    feedback: str
    final_result: str | None = None


# ------------------------------------------------------------------ pemetaan pengguna mitra


def _shadow_email(partner_name: str, ext_id: str) -> str:
    # Tanpa '@' di depan domain valid -> tidak pernah lolos validasi email register/login.
    return f"partner:{partner_name}:{ext_id}"


def _find_user(partner_name: str, ext_id: str) -> sqlite3.Row | None:
    with db.tx() as con:
        return con.execute(
            "SELECT u.* FROM partner_users p JOIN users u ON u.id = p.user_id "
            "WHERE p.partner=? AND p.external_user_id=?",
            (partner_name, ext_id),
        ).fetchone()


def _get_or_create_user(partner_name: str, ext_id: str) -> sqlite3.Row:
    user = _find_user(partner_name, ext_id)
    if user is not None:
        return user
    with db.tx() as con:
        # pwd_hash "!" tidak pernah sama dengan digest hex, jadi akun ini tidak bisa login.
        cur = con.execute(
            "INSERT OR IGNORE INTO users(email, salt, pwd_hash) VALUES(?,?,?)",
            (_shadow_email(partner_name, ext_id), secrets.token_hex(16), "!"),
        )
        if cur.rowcount == 1:
            con.execute(
                "INSERT OR IGNORE INTO partner_users(partner, external_user_id, user_id) VALUES(?,?,?)",
                (partner_name, ext_id, cur.lastrowid),
            )
    user = _find_user(partner_name, ext_id)  # menutup race: request lain mungkin membuatnya lebih dulu
    if user is None:
        raise HTTPException(status_code=503, detail="Gagal menyiapkan pengguna mitra, coba lagi.")
    return user


def _require_user(partner_name: str, ext_id: str) -> sqlite3.Row:
    user = _find_user(partner_name, ext_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Sesi tidak ditemukan")
    return user


def _out(row: sqlite3.Row, ext_id: str, quota: PartnerQuota | None = None) -> PartnerSessionOut:
    unlocked = row["status"] == "UNLOCKED"
    return PartnerSessionOut(
        session_id=row["id"],
        external_user_id=ext_id,
        topic=row["topic"],
        question=row["question"],
        status=row["status"],
        explanation=row["explanation"],
        attempts_left=attempts_left(row),
        final_result=row["final_result"] if unlocked else None,
        created_at=db.iso(row["created_at"]),
        quota=quota,
    )


# ------------------------------------------------------------------ endpoint


@router.post(
    "/sessions",
    status_code=201,
    response_model=PartnerSessionOut,
    summary="Mulai sesi belajar dengan pertanyaan bebas (hasil akhir ditahan LOCKED)",
)
def create_partner_session(body: PartnerSessionCreate, name: str = Depends(partner)):
    """AI membuat penjelasan untuk `question`. `final_result` baru terbuka setelah checkpoint lolos.

    Memotong kuota harian pengguna mitra (`external_user_id`) dan kuota harian kelompok mitra.
    """
    user = _get_or_create_user(name, body.external_user_id)
    row, q = start_session(user, body.topic, body.question, partner=name)
    return _out(row, body.external_user_id, PartnerQuota(user_limit=q.limit or 0, user_remaining=q.remaining or 0))


@router.get("/sessions", response_model=PartnerSessionListOut, summary="Riwayat sesi milik satu pengguna mitra")
def list_partner_sessions(
    external_user_id: str = Query(..., pattern=EXT_ID_PATTERN, description=_EXT_ID_DESC),
    name: str = Depends(partner),
):
    user = _find_user(name, external_user_id)
    rows = []
    if user is not None:
        with db.tx() as con:
            rows = con.execute(
                "SELECT * FROM sessions WHERE user_id=? ORDER BY created_at DESC, rowid DESC LIMIT 50", (user["id"],)
            ).fetchall()
    return PartnerSessionListOut(
        external_user_id=external_user_id,
        sessions=[
            PartnerSessionSummary(
                session_id=r["id"],
                topic=r["topic"],
                status=r["status"],
                attempts_left=attempts_left(r),
                created_at=db.iso(r["created_at"]),
            )
            for r in rows
        ],
    )


@router.get("/sessions/{sid}", response_model=PartnerSessionOut, summary="Detail sesi pengguna mitra")
def get_partner_session(
    sid: str,
    external_user_id: str = Query(..., pattern=EXT_ID_PATTERN, description=_EXT_ID_DESC),
    name: str = Depends(partner),
):
    """`final_result` bernilai `null` selama status masih `LOCKED`."""
    user = _require_user(name, external_user_id)
    return _out(load_own_session(sid, user), external_user_id)


@router.post(
    "/sessions/{sid}/checkpoint",
    response_model=PartnerCheckpointOut,
    summary="Kirim ringkasan pemahaman pengguna mitra (logic checkpoint)",
)
def partner_checkpoint(sid: str, body: PartnerCheckpointIn, name: str = Depends(partner)):
    """Lolos -> `UNLOCKED` dan `final_result` dikirim. Gagal -> `attempts_left` berkurang."""
    user = _require_user(name, body.external_user_id)
    r = submit_checkpoint(sid, user, body.summary)
    return PartnerCheckpointOut(
        passed=r.passed,
        status=r.status,
        attempts_left=r.attempts_left,
        locked_final=r.locked_final,
        feedback=r.feedback,
        final_result=r.final_result,
    )
