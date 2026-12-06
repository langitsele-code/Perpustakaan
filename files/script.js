// ===== 1. ISI DUA BARIS INI (Supabase → Project Settings → API) =====
const SUPABASE_URL = 'https://vjkvgniljcbpjumqlhig.supabase.co';
const SUPABASE_KEY = 'sb_publishable_qiPgbYDVdsJRJ44Y03LmKg_fOfeYbPx';   // pakai "anon public" key, JANGAN service_role
// ====================================================================

const configured = !SUPABASE_URL.includes('PROJECT-ANDA') && !SUPABASE_KEY.includes('ANON-KEY');
const db = configured ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let books = [], loans = [], cat = 'Semua', busy = false, mode = 'login';

function toast(msg){
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- Tampilan login / daftar ---------- */
function setMode(m){
  mode = m;
  const login = m === 'login';
  $('authTitle').innerHTML = login ? 'Masuk ke <em>E-Library</em>' : 'Buat <em>akun baru</em>';
  $('authSub').textContent = login ? 'Gunakan akun Anda untuk meminjam buku.' : 'Daftar dengan email dan kata sandi minimal 6 karakter.';
  $('authBtn').textContent = login ? 'Masuk' : 'Daftar';
  $('switchTxt').textContent = login ? 'Belum punya akun?' : 'Sudah punya akun?';
  $('switchBtn').textContent = login ? 'Daftar' : 'Masuk';
  $('fPass').autocomplete = login ? 'current-password' : 'new-password';
  $('authMsg').textContent = '';
}
$('switchBtn').onclick = () => setMode(mode === 'login' ? 'register' : 'login');

$('authForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!db) return;
  const email = $('fEmail').value.trim(), password = $('fPass').value;
  const msg = $('authMsg'); msg.className = 'msg'; msg.textContent = '';
  $('authBtn').disabled = true;
  try {
    if (mode === 'login') {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } else {
      const { data, error } = await db.auth.signUp({ email, password });
      if (error) throw error;
      if (!data.session) {   // Supabase meminta konfirmasi email
        setMode('login'); msg.className = 'msg ok';
        msg.textContent = 'Akun dibuat. Cek email Anda untuk konfirmasi, lalu masuk.';
      }
    }
  } catch (err) {
    msg.textContent = err.message === 'Invalid login credentials' ? 'Email atau kata sandi salah.' : err.message;
  } finally {
    $('authBtn').disabled = false;
  }
});

$('btnOut').onclick = async () => { await db.auth.signOut(); toast('Anda telah keluar.'); };

/* ---------- Muat data dari database ---------- */
async function muatData(){
  const [b, l] = await Promise.all([
    db.from('books').select('*').order('id'),
    db.from('loans').select('id, book_id, tgl_pinjam, tgl_jatuh_tempo, books(judul, ikon)')
      .is('tgl_kembali', null).order('tgl_pinjam', { ascending: false })   // RLS: hanya milik user login
  ]);
  if (b.error || l.error) { toast('Gagal memuat data: ' + (b.error || l.error).message); return; }
  books = b.data; loans = l.data;
  renderTabs(); render();
}

/* ---------- Batas waktu ---------- */
const fmtTgl = d => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

function statusTempo(l){
  if (!l.tgl_jatuh_tempo) return '';
  const sisa = (new Date(l.tgl_jatuh_tempo) - new Date()) / 864e5;   // selisih dalam hari
  if (sisa < 0)  return `<span class="due late">Terlambat ${Math.ceil(-sisa)} hari</span>`;
  if (sisa < 1)  return `<span class="due soon">Jatuh tempo hari ini</span>`;
  if (sisa < 3)  return `<span class="due soon">Sisa ${Math.ceil(sisa)} hari</span>`;
  return `<span class="due">Sisa ${Math.ceil(sisa)} hari</span>`;
}

/* ---------- Render ---------- */
function renderTabs(){
  const cats = ['Semua', ...new Set(books.map(b => b.kategori))];
  if (!cats.includes(cat)) cat = 'Semua';
  $('tabs').innerHTML = cats.map(c => `<button class="tab ${c===cat?'on':''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
}

function render(){
  const q = $('q').value.trim().toLowerCase();
  const list = books.filter(b =>
    (cat === 'Semua' || b.kategori === cat) &&
    (b.judul + b.penulis + b.kategori).toLowerCase().includes(q));

  $('sTotal').textContent = books.length;
  $('sPinjam').textContent = loans.length;

  // Panel "Pinjaman Saya"
  $('loanList').innerHTML = loans.length ? loans.map(l => `
    <li class="loan">
      <div class="ico">${esc(l.books?.ikon || '📘')}</div>
      <div class="t"><b>${esc(l.books?.judul)}</b><small>Dipinjam ${fmtTgl(l.tgl_pinjam)}${l.tgl_jatuh_tempo ? ` · Batas kembali <b>${fmtTgl(l.tgl_jatuh_tempo)}</b>` : ''}</small><br>${statusTempo(l)}</div>
      <button class="btn ret sm" data-r="${l.book_id}">Kembalikan</button>
    </li>`).join('')
    : '<li class="loanempty">Belum ada buku yang dipinjam. Pilih buku di katalog di bawah.</li>';

  // Katalog
  $('grid').innerHTML = list.length ? list.map(b => {
    const mine = loans.some(l => l.book_id === b.id);
    return `<article class="book">
      <div class="top">
        <div class="cover">${esc(b.ikon)}</div>
        <div><span class="tag">${esc(b.kategori)}</span><h3>${esc(b.judul)}</h3><div class="au">✍️ ${esc(b.penulis)}</div></div>
      </div>
      <div class="bot">
        <div class="stok ${b.stok<=1?'low':''}">Stok: <b>${b.stok}</b></div>
        ${mine
          ? `<button class="btn ret" data-r="${b.id}">Kembalikan</button>`
          : `<button class="btn" data-p="${b.id}" ${b.stok===0?'disabled':''}>${b.stok===0?'Habis':'Pinjam'}</button>`}
      </div>
    </article>`;
  }).join('') : '<p class="empty">Buku tidak ditemukan. Coba kata kunci atau kategori lain.</p>';
}

/* ---------- Aksi ---------- */
async function pinjam(bookId){
  if (busy) return; busy = true;
  const b = books.find(x => x.id === bookId);
  const { error } = await db.rpc('pinjam_buku', { p_book: bookId });
  busy = false;
  if (error) {
    toast(error.code === '23505' ? 'Anda sudah meminjam buku ini.' : error.message);
  } else {
    toast(`Berhasil meminjam “${b.judul}”`);
  }
  muatData();
}

async function kembali(bookId){
  if (busy) return; busy = true;
  const loan = loans.find(x => x.book_id === bookId);
  if (!loan) { busy = false; return; }
  const { error } = await db.rpc('kembalikan_buku', { p_loan: loan.id });
  busy = false;
  toast(error ? error.message : `Buku dikembalikan: “${loan.books?.judul}”`);
  muatData();
}

/* ---------- Event ---------- */
$('q').addEventListener('input', render);
$('tabs').addEventListener('click', e => {
  const t = e.target.closest('.tab'); if (!t) return;
  cat = t.dataset.c; renderTabs(); render();
});
document.addEventListener('click', e => {
  const p = e.target.closest('[data-p]'), r = e.target.closest('[data-r]');
  if (p) pinjam(+p.dataset.p);
  if (r) kembali(+r.dataset.r);
});

/* ---------- Status login ---------- */
function tampil(session){
  const masuk = !!session;
  $('authView').hidden = masuk;
  $('appView').hidden = !masuk;
  $('who').hidden = !masuk;
  if (masuk) { $('email').textContent = session.user.email; muatData(); }
  else { books = []; loans = []; $('fPass').value = ''; }
}

if (!db) {
  $('cfgWarn').hidden = false;
  $('authView').hidden = false;
} else {
  let uidSaatIni = null;
  db.auth.onAuthStateChange((_ev, session) => {
    const uid = session?.user?.id ?? null;
    if (uid === uidSaatIni && _ev !== 'INITIAL_SESSION') return;   // abaikan refresh token
    uidSaatIni = uid;
    tampil(session);
  });
}
