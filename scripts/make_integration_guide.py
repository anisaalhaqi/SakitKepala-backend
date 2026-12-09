"""Panduan Integrasi API PahamIn untuk kelompok mitra -> PDF (reportlab).

    pip install reportlab
    python scripts/make_integration_guide.py docs/Panduan-Integrasi-API-PahamIn.pdf

Memakai font Windows (Arial, Consolas) dari C:/Windows/Fonts.
"""
import sys

from reportlab.graphics.shapes import Drawing, Line, Polygon, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    CondPageBreak,
    KeepTogether,
    PageBreak,
    Paragraph,
    Preformatted,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

OUT = sys.argv[1]
FONTS = "C:/Windows/Fonts/"
pdfmetrics.registerFont(TTFont("Body", FONTS + "arial.ttf"))
pdfmetrics.registerFont(TTFont("Body-Bold", FONTS + "arialbd.ttf"))
pdfmetrics.registerFont(TTFont("Body-Italic", FONTS + "ariali.ttf"))
pdfmetrics.registerFont(TTFont("Mono", FONTS + "consola.ttf"))
pdfmetrics.registerFont(TTFont("Mono-Bold", FONTS + "consolab.ttf"))
pdfmetrics.registerFontFamily("Body", normal="Body", bold="Body-Bold", italic="Body-Italic", boldItalic="Body-Bold")

INK = colors.HexColor("#0F172A")
MUTED = colors.HexColor("#475569")
ACCENT = colors.HexColor("#2563EB")
SOFT = colors.HexColor("#EFF6FF")
LINE = colors.HexColor("#CBD5E1")
CODE_BG = colors.HexColor("#F1F5F9")
WARN_BG = colors.HexColor("#FFF7ED")
WARN = colors.HexColor("#C2410C")
OK = colors.HexColor("#15803D")

BASE = "https://sakitkepala.stei.site/api"

st = {
    "title": ParagraphStyle("title", fontName="Body-Bold", fontSize=26, leading=31, textColor=INK, spaceAfter=6),
    "subtitle": ParagraphStyle("subtitle", fontName="Body", fontSize=13, leading=18, textColor=MUTED),
    "h1": ParagraphStyle("h1", fontName="Body-Bold", fontSize=16, leading=21, textColor=INK, spaceBefore=14, spaceAfter=6),
    "h2": ParagraphStyle("h2", fontName="Body-Bold", fontSize=12, leading=16, textColor=INK, spaceBefore=10, spaceAfter=4),
    "body": ParagraphStyle("body", fontName="Body", fontSize=10, leading=14.5, textColor=INK, spaceAfter=5, alignment=TA_LEFT),
    "small": ParagraphStyle("small", fontName="Body", fontSize=8.5, leading=12, textColor=MUTED),
    "bullet": ParagraphStyle("bullet", fontName="Body", fontSize=10, leading=14.5, textColor=INK, leftIndent=12, bulletIndent=2, spaceAfter=2),
    "cell": ParagraphStyle("cell", fontName="Body", fontSize=9, leading=12.5, textColor=INK),
    "cellb": ParagraphStyle("cellb", fontName="Body-Bold", fontSize=9, leading=12.5, textColor=INK),
    "code": ParagraphStyle("code", fontName="Mono", fontSize=8.3, leading=11.2, textColor=INK),
    "note": ParagraphStyle("note", fontName="Body", fontSize=9.5, leading=13.5, textColor=INK),
}


def P(text, style="body"):
    return Paragraph(text, st[style])


def C(text):
    return f'<font name="Mono" size="9">{text}</font>'


def bullets(items):
    return [Paragraph(t, st["bullet"], bulletText="•") for t in items]


def code(text):
    block = Preformatted(text.strip("\n"), st["code"])
    t = Table([[block]], colWidths=[170 * mm])
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), CODE_BG),
                ("BOX", (0, 0), (-1, -1), 0.5, LINE),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return t


def code_small(text):
    """Blok kode setengah lebar, untuk dua contoh berdampingan."""
    block = Preformatted(text.strip("\n"), st["code"])
    t = Table([[block]], colWidths=[83 * mm])
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), CODE_BG),
                ("BOX", (0, 0), (-1, -1), 0.5, LINE),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return t


def callout(text, kind="info"):
    bg, edge = (SOFT, ACCENT) if kind == "info" else (WARN_BG, WARN)
    t = Table([[Paragraph(text, st["note"])]], colWidths=[170 * mm])
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), bg),
                ("LINEBEFORE", (0, 0), (0, -1), 3, edge),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    return t


def table(rows, widths, header=True):
    data = [[Paragraph(c, st["cellb" if header and i == 0 else "cell"]) for c in row] for i, row in enumerate(rows)]
    t = Table(data, colWidths=[w * mm for w in widths], repeatRows=1 if header else 0)
    style = [
        ("GRID", (0, 0), (-1, -1), 0.5, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    if header:
        style.append(("BACKGROUND", (0, 0), (-1, 0), CODE_BG))
    t.setStyle(TableStyle(style))
    return t


# ------------------------------------------------------------------ diagram


def arrow(d, x1, y1, x2, y2, color=MUTED):
    d.add(Line(x1, y1, x2, y2, strokeColor=color, strokeWidth=1.2))
    if x2 > x1:
        d.add(Polygon([x2, y2, x2 - 6, y2 + 3.5, x2 - 6, y2 - 3.5], fillColor=color, strokeColor=color))
    else:
        d.add(Polygon([x2, y2, x2 + 6, y2 + 3.5, x2 + 6, y2 - 3.5], fillColor=color, strokeColor=color))


def box(d, x, y, w, h, title, sub, fill=colors.white, edge=LINE, bold_color=INK, size=9.5):
    d.add(Rect(x, y, w, h, rx=6, ry=6, fillColor=fill, strokeColor=edge, strokeWidth=1))
    d.add(String(x + w / 2, y + h - 17, title, fontName="Body-Bold", fontSize=size, fillColor=bold_color, textAnchor="middle"))
    for i, line in enumerate(sub):
        d.add(String(x + w / 2, y + h - 31 - i * 11, line, fontName="Body", fontSize=7.8, fillColor=MUTED, textAnchor="middle"))


def architecture():
    d = Drawing(170 * mm, 136)
    W = 170 * mm
    bw, bh, y = 120, 74, 58
    xs = [0, (W - bw) / 2, W - bw]
    box(d, xs[0], y, bw, bh, "Aplikasi kalian", ["(mobile / web)", "TIDAK menyimpan", "API key kami"])
    box(d, xs[1], y, bw, bh, "Server kalian", ["backend / layanan", "integrasi (ACL)", "menyimpan API key di .env"], fill=SOFT, edge=ACCENT)
    box(d, xs[2], y, bw, bh, "API PahamIn", ["sakitkepala.stei.site/api", "/public/v1/*", "header X-API-Key"], fill=colors.HexColor("#F0FDF4"), edge=OK)
    mid = y + bh / 2
    arrow(d, xs[0] + bw + 2, mid + 8, xs[1] - 2, mid + 8)
    arrow(d, xs[1] - 2, mid - 8, xs[0] + bw + 2, mid - 8)
    arrow(d, xs[1] + bw + 2, mid + 8, xs[2] - 2, mid + 8, ACCENT)
    arrow(d, xs[2] - 2, mid - 8, xs[1] + bw + 2, mid - 8, OK)
    d.add(String((xs[0] + bw + xs[1]) / 2, mid + 14, "request", fontName="Body", fontSize=7.5, fillColor=MUTED, textAnchor="middle"))
    d.add(String((xs[1] + bw + xs[2]) / 2, mid + 14, "+ X-API-Key", fontName="Mono", fontSize=7.5, fillColor=ACCENT, textAnchor="middle"))
    d.add(String((xs[1] + bw + xs[2]) / 2, mid - 20, "JSON v1.0", fontName="Mono", fontSize=7.5, fillColor=OK, textAnchor="middle"))
    # langkah di bawah
    steps = [
        "A  Q&A per topik: GET /public/v1/topics, lalu GET /public/v1/qa  atau  /public/v1/questions (cache 5-10 menit)",
        "B  Sesi belajar: POST /public/v1/sessions -> tampilkan explanation -> POST /public/v1/sessions/{id}/checkpoint",
        "   Server kalian meneruskan pertanyaan & ringkasan pengguna, lalu menerjemahkan jawabannya ke format kalian",
    ]
    for i, s in enumerate(steps):
        d.add(String(4, 38 - i * 14, s, fontName="Body", fontSize=8.6, fillColor=INK))
    return d


def flow():
    d = Drawing(170 * mm, 96)
    labels = [
        ("Minta key", ["ke kelompok", "SakitKepala"]),
        ("Simpan key", ["di file .env server", "(jangan di app)"]),
        ("Coba Swagger", ["/api/docs", "tombol Authorize"]),
        ("Panggil API", ["dari server kalian", "+ timeout & cache"]),
        ("Tangani status", ["count 0, 401,", "429, server mati"]),
    ]
    n = len(labels)
    W = 170 * mm
    gap = 9
    bw = (W - gap * (n - 1)) / n
    bh = 62
    y = 30
    for i, (t, sub) in enumerate(labels):
        x = i * (bw + gap)
        box(d, x, y, bw, bh, f"{i + 1}. {t}", sub, fill=SOFT if i % 2 == 0 else colors.white, edge=ACCENT if i % 2 == 0 else LINE, size=8.8)
        if i < n - 1:
            arrow(d, x + bw + 1, y + bh / 2, x + bw + gap - 1, y + bh / 2, ACCENT)
    d.add(String(0, 8, "Sekali di awal: langkah 1-3.  Setiap kali aplikasi kalian butuh data: langkah 4-5.",
                 fontName="Body-Italic", fontSize=8.5, fillColor=MUTED))
    return d


def session_flow():
    d = Drawing(170 * mm, 104)
    labels = [
        ("Mulai sesi", ["POST /sessions", "status LOCKED,", "explanation terbuka"], SOFT, ACCENT),
        ("Pengguna belajar", ["baca explanation,", "tulis ringkasan", "dengan kata sendiri"], colors.white, LINE),
        ("Checkpoint", ["POST /sessions/{id}/", "checkpoint", "maks. 3 percobaan"], SOFT, ACCENT),
        ("UNLOCKED", ["lolos: final_result", "ikut dikirim", "(sebelumnya null)"], colors.HexColor("#F0FDF4"), OK),
    ]
    n = len(labels)
    W = 170 * mm
    gap = 12
    bw = (W - gap * (n - 1)) / n
    bh = 66
    y = 34
    for i, (t, sub, fill, edge) in enumerate(labels):
        x = i * (bw + gap)
        box(d, x, y, bw, bh, f"{i + 1}. {t}", sub, fill=fill, edge=edge, size=8.8)
        if i < n - 1:
            arrow(d, x + bw + 1, y + bh / 2, x + bw + gap - 1, y + bh / 2, ACCENT)
    d.add(String(0, 18, "Gagal checkpoint: dapat feedback, attempts_left berkurang, pengguna boleh mencoba lagi (kembali ke langkah 2).",
                 fontName="Body-Italic", fontSize=8.3, fillColor=MUTED))
    d.add(String(0, 5, "Percobaan habis: locked_final = true dan final_result tidak pernah dikirim untuk sesi itu.",
                 fontName="Body-Italic", fontSize=8.3, fillColor=WARN))
    return d


# ------------------------------------------------------------------ isi

story = []

# Sampul
story += [
    Spacer(1, 38 * mm),
    P("PANDUAN INTEGRASI API", "small"),
    Spacer(1, 4),
    P("API Mitra PahamIn", "title"),
    P("Untuk kelompok mitra yang ingin mengambil Q&amp;A konseptual per topik, atau memulai sesi belajar "
      "dengan pertanyaan bebas untuk pengguna mereka, dari aplikasi <b>PahamIn (Uji Paham Belajar)</b>, "
      "server ke server.", "subtitle"),
    Spacer(1, 14 * mm),
]
cover = table(
    [
        ["Kelompok", "SakitKepala · kelas K02 · II3160 TST × II3140 PAWM"],
        ["Base URL", C(BASE)],
        ["Dokumentasi interaktif", C(BASE + "/docs") + " (Swagger)"],
        ["Kontrak OpenAPI", C(BASE + "/openapi.json")],
        ["Versi kontrak", C("1.0") + " (prefix " + C("/api/public/v1") + ")"],
        ["Autentikasi", "Header " + C("X-API-Key") + ", satu key per kelompok"],
        ["Batas pemanggilan", "60 panggilan/menit per API key"],
        ["Kuota sesi belajar", "5 sesi/hari per pengguna kalian, 100 sesi/hari per kelompok (reset 00:00 WIB)"],
        ["Diperbarui", "9 Desember 2026 (tambah sesi belajar dengan pertanyaan bebas)"],
    ],
    [45, 125],
    header=False,
)
cover.setStyle(TableStyle([("BACKGROUND", (0, 0), (0, -1), CODE_BG)]))
story += [cover, PageBreak()]

# 1. Gambaran
story += [
    P("1. Apa yang kami sediakan", "h1"),
    P("PahamIn adalah aplikasi belajar dengan AI sebagai <i>pendamping</i>, bukan pemberi jawaban instan. "
      "Kami membuka dua layanan untuk kelompok lain lewat API publik:"),
    P("A. Q&amp;A konseptual per topik (baca saja)", "h2"),
    P("Setiap kali pengguna PahamIn membuat sesi belajar tentang sebuah topik, AI kami juga menyusun beberapa "
      "<b>pertanyaan konseptual umum beserta jawabannya</b>. Kumpulan Q&amp;A ini bisa kalian ambil dengan GET."),
    *bullets([
        "<b>FAQ / ringkasan materi</b>: tampilkan Q&amp;A di halaman materi suatu topik.",
        "<b>Pemantik diskusi</b>: tampilkan daftar pertanyaan saat sesi siaran, nobar, atau kelas berlangsung.",
        "<b>Bahan latihan</b>: pertanyaan kami bisa dijadikan bahan soal atau kartu belajar di aplikasi kalian.",
    ]),
    P("B. Sesi belajar dengan pertanyaan bebas", "h2"),
    P("Pengguna aplikasi kalian bisa bertanya apa saja tentang sebuah topik. Server kalian meneruskan "
      "pertanyaannya ke kami, AI kami menyusun <b>penjelasan</b>, lalu pengguna kalian menulis ringkasan "
      "pemahamannya (<i>logic checkpoint</i>). <b>Hasil akhir baru dikirim setelah checkpoint lolos</b>, sama "
      "seperti di aplikasi PahamIn sendiri."),
    *bullets([
        "<b>Tanya AI di halaman materi</b>: tombol \"Tanya PahamIn\" di kelas, siaran, atau hasil scan kalian.",
        "<b>Latihan paham</b>: pengguna kalian membuktikan pemahaman sebelum melihat jawaban lengkap.",
    ]),
    Spacer(1, 4),
    callout("<b>Yang tidak keluar lewat API ini:</b> data pengguna PahamIn, sesi milik pengguna lain, dan hasil akhir "
            "yang masih dikunci. Sesi belajar yang kalian buat hanya bisa dibaca oleh API key kalian sendiri, untuk "
            + C("external_user_id") + " yang sama. Tidak ada cara mengambil " + C("final_result") +
            " tanpa melewati checkpoint."),
    P("2. Alur integrasi", "h1"),
    P("Panggil API kami dari <b>server kalian</b> (backend atau layanan integrasi), bukan langsung dari aplikasi "
      "mobile. API key adalah rahasia: kalau ditaruh di aplikasi (misalnya variabel " + C("EXPO_PUBLIC_*") +
      "), siapa pun yang membongkar aplikasinya bisa membaca key itu."),
    architecture(),
    KeepTogether([P("Langkah dari awal sampai jalan:", "h2"), flow()]),
]

# 3. Akses
story += [
    CondPageBreak(30 * mm),
    P("3. Mendapatkan akses", "h1"),
    *bullets([
        "Hubungi kelompok <b>SakitKepala (K02)</b> lewat grup kelas atau kontak kami di API Registry. Sebutkan "
        "<b>nama kelompok</b> dan <b>aplikasi kalian</b>.",
        "Kami membuat <b>satu API key</b> atas nama kelompok kalian dan mengirimkannya secara pribadi (bukan di grup).",
        "Simpan key di file " + C(".env") + " server kalian, misalnya " + C("PAHAMIN_API_KEY=...") +
        ". Jangan di-commit ke Git.",
        "Kalau key bocor atau hilang, kabari kami. Key lama kami cabut dan kami buatkan yang baru.",
    ]),
    P("Coba dulu di Swagger", "h2"),
    P("Buka " + C(BASE + "/docs") + ", klik tombol <b>Authorize</b>, tempel API key di kolom <b>ApiKey</b>, lalu "
      "jalankan endpoint di bagian <i>Public Q&amp;A untuk mitra</i> atau <i>Sesi belajar untuk mitra</i>. Cara ini "
      "paling cepat untuk melihat bentuk data sebelum menulis kode. Ingat: setiap " + C("POST /sessions") +
      " yang berhasil memotong kuota harian, jadi pakai " + C("external_user_id") + " khusus uji, misalnya " +
      C("uji-1") + "."),
    Spacer(1, 6),
    callout("<b>Butuh bantuan?</b> Hubungi kelompok SakitKepala (K02) lewat grup kelas atau API Registry. Sertakan "
            "endpoint yang dipanggil, status HTTP, dan jam kejadian supaya kami bisa cek log server."),
]

# 4. Endpoint
story += [
    CondPageBreak(30 * mm),
    P("4. Referensi endpoint", "h1"),
    P("Semua endpoint memakai header " + C("X-API-Key: &lt;key kalian&gt;") + " dan mengembalikan JSON dengan "
      "field " + C("contract_version") + ". Topik dicocokkan <b>persis</b>, tidak peka huruf besar/kecil, "
      "dengan spasi berlebih dirapikan (" + C("\"  Rekursi \"") + " sama dengan " + C("\"rekursi\"") + "). Isi respons di bawah adalah contoh ilustrasi; data sebenarnya mengikuti server."),
    table(
        [
            ["Method", "Endpoint", "Kegunaan"],
            ["GET", C("/api/public/v1/topics"), "Daftar topik yang punya Q&amp;A beserta jumlahnya. Pakai untuk mencocokkan topik kalian."],
            ["GET", C("/api/public/v1/qa?topic="), "Pasangan pertanyaan + jawaban untuk satu topik."],
            ["GET", C("/api/public/v1/questions?topic="), "Hanya daftar pertanyaan untuk satu topik (tanpa jawaban)."],
            ["POST", C("/api/public/v1/sessions"), "Mulai sesi belajar dengan pertanyaan bebas. Memanggil AI."],
            ["POST", C("/api/public/v1/sessions/{id}/checkpoint"), "Kirim ringkasan pemahaman. Lolos: hasil akhir dikirim. Memanggil AI."],
            ["GET", C("/api/public/v1/sessions/{id}?external_user_id="), "Detail satu sesi (status terbaru)."],
            ["GET", C("/api/public/v1/sessions?external_user_id="), "Riwayat 50 sesi terbaru milik satu pengguna kalian."],
        ],
        [16, 86, 68],
    ),
    # topics
    P("4.1  GET /api/public/v1/topics", "h2"),
    table(
        [
            ["Parameter", "Tipe", "Wajib", "Keterangan"],
            [C("limit"), "integer", "tidak", "1-100, default 50. Topik diurutkan dari yang Q&amp;A-nya paling banyak."],
        ],
        [28, 22, 18, 102],
    ),
    Spacer(1, 5),
    code(f"""curl "{BASE}/public/v1/topics?limit=20" \\
  -H "X-API-Key: $PAHAMIN_API_KEY\""""),
    Spacer(1, 4),
    code("""{
  "contract_version": "1.0",
  "topics": [
    { "topic": "rekursi", "count": 8 },
    { "topic": "fotosintesis", "count": 4 }
  ]
}"""),
    # qa
    KeepTogether([
        P("4.2  GET /api/public/v1/qa", "h2"),
        table(
            [
                ["Parameter", "Tipe", "Wajib", "Keterangan"],
                [C("topic"), "string", "ya", "2-80 karakter. Contoh: " + C("rekursi") + "."],
                [C("limit"), "integer", "tidak", "1-50, default 20. Q&amp;A terbaru lebih dulu."],
            ],
            [28, 22, 18, 102],
        ),
    ]),
    Spacer(1, 5),
    code(f"""curl "{BASE}/public/v1/qa?topic=rekursi&limit=5" \\
  -H "X-API-Key: $PAHAMIN_API_KEY\""""),
    Spacer(1, 4),
    code("""{
  "contract_version": "1.0",
  "topic": "rekursi",
  "count": 2,
  "items": [
    { "question": "Apa itu rekursi?",
      "answer": "Fungsi yang memanggil dirinya sendiri untuk masalah yang lebih kecil ..." },
    { "question": "Mengapa rekursi butuh kasus dasar?",
      "answer": "Tanpa kasus dasar, pemanggilan tidak pernah berhenti ..." }
  ]
}"""),
    # questions
    KeepTogether([
        P("4.3  GET /api/public/v1/questions", "h2"),
        P("Parameter sama dengan " + C("/qa") + " (" + C("topic") + " wajib, " + C("limit") + " opsional). "
          "Cocok untuk pemantik diskusi ketika jawabannya tidak perlu ditampilkan."),
        code(f"""curl "{BASE}/public/v1/questions?topic=rekursi" \\
  -H "X-API-Key: $PAHAMIN_API_KEY\""""),
        Spacer(1, 4),
        code("""{
  "contract_version": "1.0",
  "topic": "rekursi",
  "count": 2,
  "questions": ["Apa itu rekursi?", "Mengapa rekursi butuh kasus dasar?"]
}"""),
    ]),
    Spacer(1, 6),
    callout("<b>Topik tanpa data bukan error.</b> Kalau belum ada pengguna yang belajar topik itu, jawabannya tetap "
            "<b>200</b> dengan " + C("\"count\": 0") + " dan daftar kosong. Tampilkan sebagai \"belum ada Q&amp;A\", "
            "jangan sebagai pesan gagal. Data bertambah seiring makin banyak sesi belajar di PahamIn."),
]

# 4.4 Sesi belajar
story += [
    CondPageBreak(60 * mm),
    P("4.4  Sesi belajar dengan pertanyaan bebas", "h2"),
    P("Pengguna kalian dikenali lewat " + C("external_user_id") + ": ID pengguna di sistem kalian sendiri "
      "(1-64 karakter: huruf, angka, " + C(". _ : @ -") + "). Kami tidak butuh akun PahamIn untuk mereka. "
      "Kuota harian, batas percobaan, dan riwayat dihitung per " + C("external_user_id") + " di dalam kelompok kalian."),
    session_flow(),
    Spacer(1, 4),
    KeepTogether([
        P("POST /api/public/v1/sessions", "h2"),
        table(
            [
                ["Field (body JSON)", "Tipe", "Wajib", "Keterangan"],
                [C("external_user_id"), "string", "ya", "ID pengguna di sistem kalian. Pakai ID acak/angka, bukan email atau nama."],
                [C("topic"), "string", "ya", "2-80 karakter, dirapikan jadi huruf kecil. Contoh: " + C("rekursi") + "."],
                [C("question"), "string", "ya", "5-1000 karakter. Pertanyaan bebas dari pengguna kalian."],
            ],
            [34, 18, 16, 102],
        ),
    ]),
    Spacer(1, 5),
    code(f"""curl -X POST "{BASE}/public/v1/sessions" \\
  -H "X-API-Key: $PAHAMIN_API_KEY" -H "Content-Type: application/json" \\
  -d '{{"external_user_id":"user-42","topic":"rekursi","question":"Kenapa rekursi butuh kasus dasar?"}}'"""),
    Spacer(1, 4),
    P("Respons <b>201</b>. " + C("final_result") + " selalu " + C("null") + " selama status " + C("LOCKED") + ".", "small"),
    code("""{
  "contract_version": "1.0",
  "session_id": "3f1c9a0e8b7d4c2fa51e6d0b9c8a7f21",
  "external_user_id": "user-42",
  "topic": "rekursi",
  "question": "Kenapa rekursi butuh kasus dasar?",
  "status": "LOCKED",
  "explanation": "Rekursi adalah fungsi yang memanggil dirinya sendiri ...",
  "attempts_left": 3,
  "final_result": null,
  "created_at": "2026-12-09T03:15:42Z",
  "quota": { "user_limit": 5, "user_remaining": 4 }
}"""),
    KeepTogether([
        P("POST /api/public/v1/sessions/{id}/checkpoint", "h2"),
        table(
            [
                ["Field (body JSON)", "Tipe", "Wajib", "Keterangan"],
                [C("external_user_id"), "string", "ya", "Harus sama dengan yang membuat sesi."],
                [C("summary"), "string", "ya", "30-2000 karakter. Intisari pemahaman dengan kata-kata pengguna sendiri. "
                 "Ringkasan yang menyalin penjelasan mentah-mentah dianggap gagal."],
            ],
            [34, 18, 16, 102],
        ),
    ]),
    Spacer(1, 5),
    code(f"""curl -X POST "{BASE}/public/v1/sessions/3f1c9a0e.../checkpoint" \\
  -H "X-API-Key: $PAHAMIN_API_KEY" -H "Content-Type: application/json" \\
  -d '{{"external_user_id":"user-42","summary":"Tanpa kasus dasar fungsi terus memanggil dirinya ..."}}'"""),
    Spacer(1, 4),
    KeepTogether([
        P("Respons <b>200</b> saat lolos (kiri) dan saat gagal (kanan):", "small"),
        Table(
            [[
                code_small("""{
  "contract_version": "1.0",
  "passed": true,
  "status": "UNLOCKED",
  "attempts_left": 2,
  "locked_final": false,
  "feedback": "Bagus, intinya sudah ...",
  "final_result": "def faktorial(n): ..."
}"""),
                code_small("""{
  "contract_version": "1.0",
  "passed": false,
  "status": "LOCKED",
  "attempts_left": 1,
  "locked_final": false,
  "feedback": "Belum menyebut ...",
  "final_result": null
}"""),
            ]],
            colWidths=[85 * mm, 85 * mm],
            style=TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (0, -1), 4),
                              ("RIGHTPADDING", (1, 0), (1, -1), 0), ("VALIGN", (0, 0), (-1, -1), "TOP")]),
        ),
    ]),
    KeepTogether([
        P("GET detail dan riwayat sesi", "h2"),
        P(C("GET /public/v1/sessions/{id}?external_user_id=user-42") + " mengembalikan bentuk yang sama dengan respons "
          "pembuatan sesi (tanpa " + C("quota") + "), dengan " + C("final_result") + " terisi hanya bila " + C("UNLOCKED") + ". "
          + C("GET /public/v1/sessions?external_user_id=user-42") + " mengembalikan " + C("{ contract_version, external_user_id, sessions: [...] }") +
          " berisi " + C("session_id") + ", " + C("topic") + ", " + C("status") + ", " + C("attempts_left") + ", dan " +
          C("created_at") + ". Pengguna yang belum pernah membuat sesi mendapat daftar kosong, bukan error."),
    ]),
    Spacer(1, 4),
    callout("<b>Endpoint sesi memanggil AI, jadi lebih lambat dan memakai kuota.</b> Pakai timeout <b>35-60 detik</b> "
            "untuk " + C("POST /sessions") + " dan " + C("/checkpoint") + ". Kalau AI kami gagal, kalian dapat <b>503</b> "
            "dan kuota maupun jatah percobaan <b>tidak terpotong</b>. Jangan mengulang " + C("POST /sessions") +
            " secara otomatis setelah timeout: sesinya mungkin sudah terbuat. Cek dulu lewat riwayat sesi.", "warn"),
]

# 5. Error
story += [
    CondPageBreak(30 * mm),
    P("5. Status, error, dan batas pemanggilan", "h1"),
    table(
        [
            ["Status", "Arti", "Yang sebaiknya kalian lakukan"],
            ["200", "Berhasil (termasuk " + C("count: 0") + ")", "Tampilkan data; kalau kosong tampilkan \"belum ada Q&amp;A\"."],
            ["401", C("{\"detail\": \"X-API-Key tidak ada\"}") + " atau " + C("\"X-API-Key tidak valid\""),
             "Cek header dan isi .env server. Jangan diulang terus; hubungi kami kalau key dicabut."],
            ["404", "Sesi tidak ditemukan: " + C("id") + " salah, atau sesi milik " + C("external_user_id") +
             " / kelompok lain", "Pastikan " + C("external_user_id") + " sama dengan yang membuat sesi."],
            ["409", C("ALREADY_UNLOCKED") + " (sesi sudah terbuka) atau " + C("ATTEMPTS_EXHAUSTED") + " (3 percobaan habis)",
             "Ambil hasil lewat GET detail sesi, atau ajak pengguna memulai sesi baru."],
            ["422", "Parameter tidak valid, misalnya topic kurang dari 2 karakter, summary kurang dari 30 karakter, "
             "atau " + C("external_user_id") + " berisi spasi",
             "Perbaiki parameter. Format bawaan FastAPI: " + C("{\"detail\": [ ... ]}") + "."],
            ["429", "Batas pemanggilan terlampaui (ada header " + C("Retry-After: 60") + "), " + C("QUOTA_EXCEEDED") +
             " (kuota harian satu pengguna kalian habis), atau " + C("PARTNER_QUOTA_EXCEEDED") + " (kuota harian kelompok habis)",
             "Tunggu sesuai Retry-After, pakai cache. Untuk kuota: tampilkan \"coba lagi besok\"; kuota reset 00:00 WIB."],
            ["503", "AI atau database kami sedang tidak tersedia", "Kuota dan percobaan tidak terpotong. Coba lagi beberapa saat kemudian."],
            ["5xx / timeout", "Server kami sedang bermasalah", "Pakai data cache lama atau sembunyikan bagian itu. Aplikasi kalian tetap jalan."],
        ],
        [22, 70, 78],
    ),
    P("Error bisnis berbentuk " + C("{\"detail\": {\"code\": \"QUOTA_EXCEEDED\", \"message\": \"...\"}}") +
      ". Cocokkan dengan " + C("code") + ", jangan dengan " + C("message") + ".", "small"),
    Spacer(1, 4),
    KeepTogether([P("Batas pemanggilan dan kuota", "h2"), *bullets([
        "<b>60 panggilan per menit per API key</b> untuk semua " + C("/public/v1/*") + ", termasuk endpoint sesi. "
        "Kena batas: 429 + " + C("Retry-After") + ".",
        "Gateway kami juga membatasi <b>10 request/detik per IP</b> (burst 20).",
        "<b>Kuota sesi belajar</b>: " + C("POST /sessions") + " yang berhasil memakai 1 kuota. Batasnya <b>5 sesi/hari per "
        + C("external_user_id") + "</b> dan <b>100 sesi/hari per kelompok</b>. Checkpoint tidak memakai kuota.",
        "Q&amp;A: simpan hasil per topik di cache <b>5-10 menit</b> dan pakai <b>timeout 4-5 detik</b>. "
        "Sesi belajar: <b>timeout 35-60 detik</b>, jangan di-cache.",
    ])]),
]

# 6. Contoh kode
story += [
    CondPageBreak(30 * mm),
    P("6. Contoh kode di server kalian", "h1"),
    P("Contoh Q&amp;A di bawah sudah memakai timeout, cache, dan penanganan server mati. Hasilnya selalu berbentuk "
      + C("{ status, items }") + " sehingga aplikasi kalian tidak perlu tahu detail API kami. Contoh sesi belajar "
      "mengembalikan " + C("{ ok, data }") + " atau " + C("{ ok: false, status, code }") + ". Pola ini disebut "
      "<i>Anti-Corruption Layer</i>: kalau kontrak kami berubah, yang diubah hanya file ini."),
    KeepTogether([P("JavaScript (Node.js 18+, tanpa library tambahan)", "h2"), code(r"""// pahamin.js - adapter ke API PahamIn
const BASE = 'https://sakitkepala.stei.site/api/public/v1';
const KEY = process.env.PAHAMIN_API_KEY;          // simpan di .env server, bukan di aplikasi
const cache = new Map();                           // topic -> { at, items }
const TTL_MS = 5 * 60 * 1000;

export async function getQa(topic) {
  const key = topic.trim().toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return { status: 'ok', items: hit.items };

  try {
    const res = await fetch(`${BASE}/qa?topic=${encodeURIComponent(key)}&limit=10`, {
      headers: { 'X-API-Key': KEY, Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const items = data.items.map((qa) => ({ pertanyaan: qa.question, jawaban: qa.answer }));
    cache.set(key, { at: Date.now(), items });
    return { status: items.length ? 'ok' : 'empty', items };
  } catch (err) {
    console.warn('PahamIn tidak bisa dihubungi:', err.message);
    return hit ? { status: 'stale', items: hit.items } : { status: 'unavailable', items: [] };
  }
}""")]),
    KeepTogether([P("Python (requests)", "h2"), code(r"""# pahamin.py - adapter ke API PahamIn
import os, time, requests

BASE = "https://sakitkepala.stei.site/api/public/v1"
KEY = os.environ["PAHAMIN_API_KEY"]
_cache: dict[str, tuple[float, list]] = {}

def get_questions(topic: str) -> dict:
    key = " ".join(topic.split()).lower()
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < 300:
        return {"status": "ok", "items": hit[1]}
    try:
        r = requests.get(f"{BASE}/questions", params={"topic": key, "limit": 10},
                         headers={"X-API-Key": KEY}, timeout=5)
        r.raise_for_status()
        items = r.json()["questions"]
    except (requests.RequestException, KeyError, ValueError):
        return {"status": "stale", "items": hit[1]} if hit else {"status": "unavailable", "items": []}
    _cache[key] = (time.time(), items)
    return {"status": "ok" if items else "empty", "items": items}""")]),
    KeepTogether([P("JavaScript: sesi belajar", "h2"), code(r"""// pahamin-sesi.js - adapter sesi belajar PahamIn (tanpa cache: tiap sesi unik)
const BASE = 'https://sakitkepala.stei.site/api/public/v1';
const KEY = process.env.PAHAMIN_API_KEY;

async function call(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'X-API-Key': KEY, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(60000),            // endpoint ini memanggil AI
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, status: res.status, code: data.detail?.code ?? null };
  return { ok: true, data };
}

// userId = ID pengguna di sistem kalian (bukan email)
export const mulaiSesi = (userId, topic, question) =>
  call('POST', '/sessions', { external_user_id: userId, topic, question });

export const kirimRingkasan = (userId, sessionId, summary) =>
  call('POST', `/sessions/${sessionId}/checkpoint`, { external_user_id: userId, summary });

export const detailSesi = (userId, sessionId) =>
  call('GET', `/sessions/${sessionId}?external_user_id=${encodeURIComponent(userId)}`);""")]),
    KeepTogether([P("Menyambungkan ke aplikasi kalian", "h2"),
    P("Buat endpoint di server kalian, misalnya " + C("GET /api/faq?topic=") + " untuk Q&amp;A atau "
      + C("POST /api/tanya") + " dan " + C("POST /api/tanya/{id}/ringkasan") + " untuk sesi belajar, yang memanggil "
      "fungsi di atas dengan ID pengguna yang sedang login. Aplikasi mobile kalian cukup memanggil endpoint itu dengan "
      "login kalian sendiri. API key kami tidak pernah sampai ke HP pengguna.")]),
]

# 7. Tips & checklist
story += [
    CondPageBreak(30 * mm),
    P("7. Tips mencocokkan topik dan sesi belajar", "h1"),
    *bullets([
        "Topik kami berasal dari apa yang diketik pengguna saat membuat sesi, lalu dirapikan menjadi huruf kecil. "
        "Contoh: " + C("rekursi") + ", " + C("fotosintesis") + ", " + C("hukum newton") + ".",
        "Panggil " + C("/topics") + " sesekali (misalnya sehari sekali) untuk melihat topik apa saja yang tersedia, "
        "lalu petakan ke kategori atau tag di aplikasi kalian.",
        "Kalau topik kalian lebih panjang (misalnya \"Mengenal Hukum Newton\"), coba juga kata kuncinya "
        "(" + C("hukum newton") + ") atau cocokkan dengan daftar dari " + C("/topics") + ".",
        "Field baru bisa saja kami tambahkan di versi 1.x. Abaikan field yang tidak kalian kenal. Perubahan yang "
        "merusak kontrak akan memakai prefix baru (" + C("/api/public/v2") + ").",
    ]),
    P("Tips sesi belajar", "h2"),
    *bullets([
        "Pakai ID internal yang tidak bisa ditebak sebagai " + C("external_user_id") + " (misalnya angka atau UUID "
        "pengguna kalian). Hindari email, NIM, atau nama: ID ini kami simpan bersama riwayat sesi.",
        "Simpan " + C("session_id") + " di sisi kalian supaya pengguna bisa melanjutkan checkpoint nanti. Status "
        "terbaru selalu bisa diambil lagi lewat GET detail sesi.",
        "Tampilkan " + C("feedback") + " dan " + C("attempts_left") + " saat checkpoint gagal, supaya pengguna tahu "
        "bagian mana yang perlu diperbaiki. Jangan menampilkan tombol \"lihat jawaban\" sebelum " + C("UNLOCKED") + ".",
        "Pertanyaan dan ringkasan yang kalian kirim diproses AI kami. Jangan mengirim data pribadi di dalam teksnya.",
    ]),
    P("8. Checklist sebelum demo", "h1"),
    table(
        [
            ["", "Langkah"],
            ["□", "API key sudah diterima dan disimpan di " + C(".env") + " server (tidak di-commit, tidak di aplikasi)."],
            ["□", "Sudah mencoba " + C("/topics") + " dan " + C("/qa") + " di Swagger dengan tombol Authorize."],
            ["□", "Panggilan dari server kalian memakai timeout 4-5 detik dan cache 5-10 menit."],
            ["□", "Aplikasi menampilkan \"belum ada Q&amp;A\" saat " + C("count: 0") + "."],
            ["□", "Aplikasi tetap jalan saat API kami mati (bagian Q&amp;A disembunyikan atau memakai data cache)."],
            ["□", "Tidak ada panggilan berulang di setiap render atau scroll (aman dari 429)."],
            ["□", "Sesi belajar: " + C("external_user_id") + " memakai ID internal, bukan email atau nama."],
            ["□", "Sesi belajar: timeout 35-60 detik, tanpa retry otomatis untuk " + C("POST /sessions") + "."],
            ["□", "Sesi belajar: " + C("final_result") + " hanya ditampilkan setelah status " + C("UNLOCKED") +
             "; 429 kuota dan 409 percobaan habis ditampilkan sebagai pesan yang jelas."],
        ],
        [10, 160],
    ),

]


def on_page(canvas, doc):
    canvas.saveState()
    w, h = A4
    if doc.page == 1:
        canvas.setFillColor(ACCENT)
        canvas.rect(0, h - 14 * mm, w, 14 * mm, stroke=0, fill=1)
        canvas.setFillColor(colors.white)
        canvas.setFont("Body-Bold", 10)
        canvas.drawString(20 * mm, h - 9 * mm, "PahamIn · Kelompok SakitKepala (K02)")
    else:
        canvas.setStrokeColor(LINE)
        canvas.line(20 * mm, h - 14 * mm, w - 20 * mm, h - 14 * mm)
        canvas.setFont("Body", 8)
        canvas.setFillColor(MUTED)
        canvas.drawString(20 * mm, h - 11 * mm, "Panduan Integrasi API PahamIn · kontrak v1.0")
        canvas.drawRightString(w - 20 * mm, 12 * mm, f"Halaman {doc.page}")
        canvas.drawString(20 * mm, 12 * mm, BASE)
    canvas.restoreState()


doc = SimpleDocTemplate(
    OUT,
    pagesize=A4,
    leftMargin=20 * mm,
    rightMargin=20 * mm,
    topMargin=20 * mm,
    bottomMargin=20 * mm,
    title="Panduan Integrasi API PahamIn",
    author="Kelompok SakitKepala (K02)",
    subject="API Q&A konseptual dan sesi belajar untuk kelompok mitra",
)
doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
print("OK", OUT)
