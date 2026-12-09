// Aturan form sama dengan batas di backend, jadi error 422 jarang muncul.

export const LIMITS = {
  password: { min: 8, max: 128 },
  topic: { min: 2, max: 80 },
  question: { min: 5, max: 1000 },
  summary: { min: 30, max: 2000 },
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const lengthError = (value, { min, max }, label) => {
  const n = value.length;
  if (n < min) return `${label} minimal ${min} karakter.`;
  if (n > max) return `${label} maksimal ${max} karakter.`;
  return null;
};

const clean = (errors) => Object.fromEntries(Object.entries(errors).filter(([, v]) => v));

export function validateCredentials({ email = '', password = '', confirmPassword } = {}) {
  const e = email.trim();
  return clean({
    email: !e ? 'Email wajib diisi.' : EMAIL_RE.test(e) && e.length <= 254 ? null : 'Format email tidak valid.',
    password: lengthError(password, LIMITS.password, 'Kata sandi'),
    // hanya diperiksa saat daftar (confirmPassword diberikan)
    confirmPassword:
      confirmPassword === undefined
        ? null
        : !confirmPassword
          ? 'Ulangi kata sandi.'
          : confirmPassword !== password
            ? 'Kata sandi tidak sama.'
            : null,
  });
}

export function validateSessionForm({ topic = '', question = '' }) {
  return clean({
    topic: lengthError(topic.trim(), LIMITS.topic, 'Topik'),
    question: lengthError(question.trim(), LIMITS.question, 'Pertanyaan'),
  });
}

// Sama dengan textutil.copy_ratio di backend: porsi potongan 5-kata intisari yang identik dengan penjelasan.
// Server menolak >= 60% sebagai salinan mentah DAN tetap memotong satu percobaan, jadi dicegah di sini.
export const COPY_THRESHOLD = 0.6;
const WORD_RE = /[\p{L}\p{N}_]+/gu;

function shingles(text, n) {
  const ws = (text.toLowerCase().match(WORD_RE)) || [];
  const out = new Set();
  for (let i = 0; i + n <= ws.length; i += 1) out.add(ws.slice(i, i + n).join(' '));
  return out;
}

export function copyRatio(candidate = '', source = '', n = 5) {
  const cand = shingles(candidate, n);
  if (!cand.size) return 0;
  const src = shingles(source, n);
  let shared = 0;
  cand.forEach((s) => {
    if (src.has(s)) shared += 1;
  });
  return shared / cand.size;
}

export function validateSummary(summary = '', explanation = '') {
  const text = summary.trim();
  const length = lengthError(text, LIMITS.summary, 'Intisari');
  if (length) return { summary: length };
  if (explanation && copyRatio(text, explanation) >= COPY_THRESHOLD) {
    return {
      summary: 'Tulisanmu masih terlalu mirip dengan penjelasan. Tulis ulang dengan kata-katamu sendiri agar percobaanmu tidak terbuang.',
    };
  }
  return {};
}
