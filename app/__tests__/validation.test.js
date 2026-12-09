import { copyRatio, validateCredentials, validateSessionForm, validateSummary } from '../src/validation';

test('kredensial valid tidak punya error', () => {
  expect(validateCredentials({ email: 'demo@sakitkepala.test', password: '12345678' })).toEqual({});
});

test('email tidak valid dan kata sandi pendek ditolak', () => {
  const e = validateCredentials({ email: 'bukan-email', password: '123' });
  expect(e.email).toBeTruthy();
  expect(e.password).toMatch(/minimal 8/);
});

test('batas topik 2–80 dan pertanyaan 5–1000 karakter', () => {
  expect(validateSessionForm({ topic: 'a', question: 'halo' })).toEqual({
    topic: 'Topik minimal 2 karakter.',
    question: 'Pertanyaan minimal 5 karakter.',
  });
  expect(validateSessionForm({ topic: 'x'.repeat(81), question: 'apa itu rekursi?' }).topic).toMatch(/maksimal 80/);
  expect(validateSessionForm({ topic: 'rekursi', question: 'apa itu rekursi?' })).toEqual({});
});

test('intisari dihitung setelah spasi di tepi dibuang', () => {
  expect(validateSummary('   terlalu pendek   ').summary).toMatch(/minimal 30/);
  expect(validateSummary('x'.repeat(30))).toEqual({});
  expect(validateSummary('x'.repeat(2001)).summary).toMatch(/maksimal 2000/);
});

test('daftar: ulangi kata sandi wajib diisi dan harus sama', () => {
  const base = { email: 'a@b.co', password: '12345678' };
  expect(validateCredentials({ ...base, confirmPassword: '' }).confirmPassword).toMatch(/Ulangi/);
  expect(validateCredentials({ ...base, confirmPassword: '12345679' }).confirmPassword).toMatch(/tidak sama/);
  expect(validateCredentials({ ...base, confirmPassword: '12345678' })).toEqual({});
  expect(validateCredentials(base)).toEqual({}); // masuk: tidak ada konfirmasi
});

test('copyRatio sama dengan aturan backend (potongan 5 kata)', () => {
  const src = 'Rekursi adalah fungsi yang memanggil dirinya sendiri sampai mencapai kasus dasar lalu berhenti';
  expect(copyRatio(src, src)).toBe(1);
  expect(copyRatio('Fungsi ini terus memanggil versi kecil masalahnya, dan berhenti di titik dasar.', src)).toBe(0);
  expect(copyRatio('terlalu pendek', src)).toBe(0);
});

test('intisari yang menyalin penjelasan ditolak sebelum dikirim', () => {
  const explanation = 'Rekursi adalah fungsi yang memanggil dirinya sendiri sampai mencapai kasus dasar lalu berhenti dan hasilnya digabung';
  expect(validateSummary(explanation, explanation).summary).toMatch(/terlalu mirip/);
  expect(
    validateSummary('Intinya fungsi memecah masalah jadi versi lebih kecil, dan wajib punya titik berhenti.', explanation),
  ).toEqual({});
});
