'use strict';
/* Laporan Keuangan Tiga Cabang — web app (GitHub Pages, bisa dipasang di iPhone).
   Data: keu-<peran>.enc di branch keuangan-data repo auto-order, dikirim app Auto Order di Server PC AM.
   Format file: "KU1\n" + salt(16) + iv(12) + AES-256-GCM( gzip(JSON) ), kunci = PBKDF2-SHA256 200.000x dari sandi peran. */
const KONF = { repo: 'remotedesktopdf/auto-order', cabangData: 'keuangan-data' };
const PERAN = {
  pemilik:    { nama: 'Pemilik',       tab: ['ringkasan','penjualan','pelanggan','piutang','pembelian','kas','neraca','labarugi','kecurangan'] },
  supervisor: { nama: 'Supervisor',    tab: ['kas','penjualan'] },
  gudang:     { nama: 'Kepala Gudang', tab: ['penjualan','pelanggan'] },
};
const NAMA_TAB = { ringkasan:'Ringkasan', penjualan:'Penjualan', pembelian:'Pembelian', pelanggan:'Pelanggan', piutang:'Piutang',
  kas:'Kas & Bank Harian', neraca:'Neraca', labarugi:'Laba Rugi', kecurangan:'Cek Kecurangan' };
const WARNA = ['#a78bfa','#f472b6','#38bdf8','#34d399','#fbbf24','#fb7185','#818cf8','#2dd4bf'];
const WARNA_CAB = { Andrian:'#a78bfa', Delvino:'#38bdf8', DF:'#f472b6' };
const $ = s => document.querySelector(s);
const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [x, y] of Object.entries(a)) { if (x === 'class') e.className = y; else if (x.startsWith('on')) e.addEventListener(x.slice(2), y); else if (x === 'html') e.innerHTML = y; else e.setAttribute(x, y); } k.flat().forEach(c => c != null && e.append(c.nodeType ? c : document.createTextNode(c))); return e; };
const S = { net: false, peran: 'pemilik', data: null, cabang: 'Semua', periode: 6, grafik: 'bar', tab: null, charts: [] };

/* ---------- format ---------- */
const fRp = v => (v < 0 ? '-' : '') + 'Rp ' + Math.round(Math.abs(v || 0)).toLocaleString('id-ID');
const fRpS = v => { const a = Math.abs(v || 0), s = v < 0 ? '-' : ''; if (a >= 1e9) return s + 'Rp ' + (a / 1e9).toFixed(2).replace('.', ',') + ' M'; if (a >= 1e6) return s + 'Rp ' + (a / 1e6).toFixed(1).replace('.', ',') + ' jt'; if (a >= 1e3) return s + 'Rp ' + Math.round(a / 1e3) + ' rb'; return s + 'Rp ' + Math.round(a); };
const fN = v => Math.round(v || 0).toLocaleString('id-ID');
const BLN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const fYM = ym => BLN[+ym.slice(5, 7) - 1] + ' ' + ym.slice(2, 4);
const fTgl = t => t ? (+t.slice(8, 10)) + ' ' + BLN[+t.slice(5, 7) - 1] + ' ' + t.slice(0, 4) : '-';
const fTglP = t => (+t.slice(8, 10)) + ' ' + BLN[+t.slice(5, 7) - 1];
const ymd = d => d.toISOString().slice(0, 10);
const tambahHari = (t, n) => { const d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
const daftarBulan = (akhir, n) => { const out = []; let y = +akhir.slice(0, 4), m = +akhir.slice(5, 7); for (let i = 0; i < n; i++) { out.unshift(y + '-' + String(m).padStart(2, '0')); if (--m === 0) { m = 12; y--; } } return out; };
const persen = (a, b) => b ? ((a - b) / Math.abs(b) * 100) : 0;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));

/* ---------- efek riak di semua tombol ---------- */
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('button'); if (!b) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
  if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
  b.style.overflow = 'hidden';
  const s = el('span', { class: 'riak' }); s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.append(s); setTimeout(() => s.remove(), 650);
});

/* ---------- kripto ---------- */
async function kunci(sandi, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(sandi), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
async function bukaData(buf, sandi) {
  const b = new Uint8Array(buf);
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'KU1\n') throw new Error('File data tidak dikenal');
  const salt = b.subarray(4, 20), iv = b.subarray(20, 32), ct = b.subarray(32);
  let gz;
  try { gz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await kunci(sandi, salt), ct); }
  catch { throw new Error('Sandi salah'); }
  const ds = new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip')));
  return JSON.parse(await ds.text());
}
async function ambilFile(peran) {
  const nama = 'keu-' + peran + '.enc';
  const urls = [
    `https://api.github.com/repos/${KONF.repo}/contents/${nama}?ref=${KONF.cabangData}`,
    `https://raw.githubusercontent.com/${KONF.repo}/${KONF.cabangData}/${nama}?t=${Date.now()}`,
  ];
  let err;
  for (const u of urls) {
    try {
      const r = await fetch(u, { cache: 'no-store', headers: u.includes('api.github') ? { Accept: 'application/vnd.github.raw' } : {} });
      if (r.ok) { const buf = await r.arrayBuffer(); try { await simpanCache(peran, buf); } catch {} return buf; }
      err = new Error('Data belum tersedia (' + r.status + ')');
    } catch (e) { err = e; }
  }
  const c = await bacaCache(peran); if (c) return c;
  throw err || new Error('Tidak bisa mengambil data');
}
/* simpan file terenkripsi terakhir supaya tetap bisa dibuka tanpa sinyal */
function idb() { return new Promise((ok, no) => { const r = indexedDB.open('keu', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function simpanCache(k, v) { const d = await idb(); return new Promise(ok => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(v, k); t.oncomplete = ok; }); }
async function bacaCache(k) { try { const d = await idb(); return await new Promise(ok => { const r = d.transaction('f').objectStore('f').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }); } catch { return null; } }

/* ---------- masuk ---------- */
document.querySelectorAll('.btn-peran').forEach(b => b.onclick = () => {
  document.querySelectorAll('.btn-peran').forEach(x => x.classList.toggle('aktif', x === b)); S.peran = b.dataset.p; $('#sandi').focus();
});
$('#btnMasuk').onclick = masuk;
$('#sandi').addEventListener('keydown', e => e.key === 'Enter' && masuk());
async function masuk(otomatis) {
  const sandi = otomatis?.sandi ?? $('#sandi').value; if (!sandi) { $('#pesanMasuk').textContent = 'Isi sandi dulu'; return; }
  if (otomatis?.peran) S.peran = otomatis.peran;
  muat(true, 'Membuka data ' + PERAN[S.peran].nama + '…');
  try {
    const q = new URLSearchParams(location.search);
    const data = q.has('demo') ? demo(S.peran) : q.has('json') ? (await (await fetch(q.get('json'))).json())[S.peran] : await bukaData(await ambilFile(S.peran), sandi);
    S.data = data; S.sandi = sandi;
    if (!otomatis && $('#ingat').checked) localStorage.setItem('keu_masuk', JSON.stringify({ peran: S.peran, sandi }));
    mulaiApp();
  } catch (e) {
    $('#pesanMasuk').textContent = e.message; if (otomatis) localStorage.removeItem('keu_masuk');
    $('#masuk').hidden = false; $('#app').hidden = true;
  } finally { muat(false); }
}
$('#btnKeluar').onclick = () => { localStorage.removeItem('keu_masuk'); location.reload(); };
$('#btnSegar').onclick = async () => { muat(true, 'Mengambil data terbaru…'); try { if (!new URLSearchParams(location.search).has('demo')) S.data = await bukaData(await ambilFile(S.peran), S.sandi); gambar(); } catch (e) { alertKaca(e.message); } finally { muat(false); } };
function muat(on, t) { $('#muat').hidden = !on; if (t) $('#muatTeks').textContent = t; }
function alertKaca(isi) { $('#isiLembar').innerHTML = ''; $('#isiLembar').append(typeof isi === 'string' ? el('p', {}, isi) : isi); $('#lembar').hidden = false; }
$('#tutupLembar').onclick = () => $('#lembar').hidden = true;
$('#lembar').onclick = e => { if (e.target.id === 'lembar') $('#lembar').hidden = true; };

/* ---------- kerangka app ---------- */
function mulaiApp() {
  $('#masuk').hidden = true; $('#app').hidden = false;
  const p = PERAN[S.peran]; $('#judulApp').textContent = 'Laporan ' + p.nama;
  const cabs = Object.keys(S.data.cabang);
  const seg = $('#segCabang'); seg.innerHTML = '';
  ['Semua', ...cabs].forEach(c => seg.append(el('button', { class: c === S.cabang ? 'aktif' : '', onclick: () => { S.cabang = c; seg.querySelectorAll('button').forEach(b => b.classList.toggle('aktif', b.textContent === c)); gambar(); } }, c)));
  $('#selPeriode').onchange = e => { S.periode = +e.target.value; gambar(); };
  document.querySelectorAll('#segGrafik button').forEach(b => b.onclick = () => { S.grafik = b.dataset.g; document.querySelectorAll('#segGrafik button').forEach(x => x.classList.toggle('aktif', x === b)); gambar(); });
  S.tab = S.tab && p.tab.includes(S.tab) ? S.tab : p.tab[0];
  gambar();
}
const modeFaktur = () => cabDipilih().length > 0 && cabDipilih().every(c => S.data.cabang[c].sumber === 'faktur');
function tabAktif() {
  return PERAN[S.peran].tab;
}
function gambar() {
  const p = PERAN[S.peran], nav = $('#tab'); nav.innerHTML = '';
  const nTemuan = cabDipilih().reduce((a, c) => a + (S.data.cabang[c].temuan || []).filter(t => t.level === 'tinggi').length, 0);
  const tabs = tabAktif(); if (!tabs.includes(S.tab)) S.tab = tabs[0];
  tabs.forEach(t => nav.append(el('button', { class: t === S.tab ? 'aktif' : '', onclick: () => { S.tab = t; gambar(); window.scrollTo({ top: 0, behavior: 'smooth' }); } },
    t === 'neraca' && modeFaktur() ? 'Cek Balik Bulanan' : NAMA_TAB[t], t === 'kecurangan' && nTemuan ? el('span', { class: 'lencana' }, nTemuan) : null)));
  const sampai = cabDipilih().map(c => c + ' s/d ' + fTglP(S.data.cabang[c].sampai || S.data.dibuat.slice(0, 10))).join(' · ');
  $('#infoData').textContent = sampai + ' · dikirim ' + new Date(S.data.dibuat).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  S.charts.forEach(c => c.destroy()); S.charts = [];
  const isi = $('#isi'); isi.innerHTML = '';
  const dasar = cabDipilih().filter(c => S.data.cabang[c].dasar);
  if (dasar.length) isi.append(el('div', { class: 'panel kaca', style: 'border-color:#fbbf24' }, el('p', { class: 'info', style: 'margin:0' },
    '⚠ ' + dasar.join(' & ') + ': kolom keuangan belum dipasang di SyncTool. Yang tampil baru omset, pembelian, barang, dan cek balik faktur. Pelanggan, piutang, dan kas per akun muncul setelah SQL baru dipasang di PC cabang itu.')));
  ({ ringkasan: vRingkasan, penjualan: vPenjualan, pembelian: vPembelian, pelanggan: vPelanggan, piutang: vPiutang, kas: vKas, neraca: vNeraca, labarugi: vLabaRugi, kecurangan: vKecurangan })[S.tab](isi);
}
const cabDipilih = () => S.cabang === 'Semua' ? Object.keys(S.data.cabang) : [S.cabang];
const tglAkhir = () => cabDipilih().map(c => S.data.cabang[c].sampai || S.data.dibuat.slice(0, 10)).sort().pop();
const bulanPeriode = () => daftarBulan(tglAkhir(), S.periode);

/* ---------- bantu data ---------- */
// jumlahkan seri harian {tgl:[...]} semua cabang terpilih per bulan
function perBulan(ambil, idx = 0) {
  const bl = bulanPeriode(), out = {}; bl.forEach(b => out[b] = 0);
  cabDipilih().forEach(c => { const h = ambil(S.data.cabang[c]) || {}; for (const [t, v] of Object.entries(h)) { const b = t.slice(0, 7); if (b in out) out[b] += v[idx] || 0; } });
  return bl.map(b => out[b]);
}
function perBulanCab(ambil, idx = 0) {
  const bl = bulanPeriode();
  return cabDipilih().map(c => { const h = ambil(S.data.cabang[c]) || {}, o = {}; bl.forEach(b => o[b] = 0); for (const [t, v] of Object.entries(h)) { const b = t.slice(0, 7); if (b in o) o[b] += v[idx] || 0; } return { c, d: bl.map(b => o[b]) }; });
}
function harian(ambil, n, idx = 0) {
  const akhir = tglAkhir(), tg = []; for (let i = n - 1; i >= 0; i--) tg.push(tambahHari(akhir, -i));
  return { tg, cab: cabDipilih().map(c => { const h = ambil(S.data.cabang[c]) || {}; return { c, d: tg.map(t => (h[t] || [])[idx] || 0) }; }) };
}

/* ---------- grafik ---------- */
function grad(ctx, warna) { const g = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height || 300); g.addColorStop(0, warna + 'f2'); g.addColorStop(1, warna + '70'); return g; }
function grafik(wadah, labels, seri, o = {}) {
  const box = el('div', { class: 'grafik' + (o.pendek ? ' pendek' : '') }), cv = el('canvas'); box.append(cv); wadah.append(box);
  const tipe = o.tipe || S.grafik, ctx = cv.getContext('2d');
  const ch = new Chart(ctx, {
    type: tipe,
    data: { labels, datasets: seri.map((s, i) => { const w = s.warna || WARNA[i % WARNA.length]; return {
      label: s.label, data: s.data, type: s.tipe || tipe, yAxisID: s.sumbu || 'y',
      backgroundColor: (s.tipe || tipe) === 'line' ? grad(ctx, w).constructor ? w + '33' : w : grad(ctx, w), borderColor: w,
      borderWidth: (s.tipe || tipe) === 'line' ? 2.5 : 0, borderRadius: 8, borderSkipped: false, fill: (s.tipe || tipe) === 'line' && seri.length < 3,
      tension: .38, pointRadius: labels.length > 40 ? 0 : 3, pointHoverRadius: 6, stack: o.tumpuk ? 'a' : undefined, maxBarThickness: 38 }; }) },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      animation: { duration: 700, easing: 'easeOutQuart' },
      plugins: { legend: { display: seri.length > 1, labels: { color: '#e9e5ff', usePointStyle: true, boxWidth: 8 } },
        tooltip: { backgroundColor: 'rgba(25,15,60,.92)', borderColor: 'rgba(255,255,255,.2)', borderWidth: 1, padding: 12, cornerRadius: 12,
          callbacks: { label: c => ' ' + c.dataset.label + ': ' + (o.qty || c.dataset.yAxisID === 'y2' ? fN(c.raw) : fRp(c.raw)) } } },
      scales: { x: { stacked: !!o.tumpuk, ticks: { color: 'rgba(235,232,255,.6)', maxRotation: 0, autoSkip: true }, grid: { display: false } },
        y: { stacked: !!o.tumpuk, ticks: { color: 'rgba(235,232,255,.6)', ...(o.qty ? { precision: 0 } : {}), callback: v => o.qty ? fN(v) : fRpS(v) }, grid: { color: 'rgba(255,255,255,.07)' } },
        ...(seri.some(s => s.sumbu === 'y2') ? { y2: { position: 'right', ticks: { color: 'rgba(235,232,255,.6)', callback: v => fN(v) }, grid: { display: false } } } : {}) } },
  });
  // garis: isi gradasi
  ch.data.datasets.forEach((d, i) => { if (d.type === 'line') d.backgroundColor = grad(ctx, seri[i].warna || WARNA[i % WARNA.length]).constructor && (() => { const g = ctx.createLinearGradient(0, 0, 0, 300); const w = seri[i].warna || WARNA[i % WARNA.length]; g.addColorStop(0, w + '55'); g.addColorStop(1, w + '00'); return g; })(); });
  ch.update('none'); S.charts.push(ch); return ch;
}
const panel = (judul, ket, ...isi) => el('div', { class: 'panel kaca' }, el('h3', {}, judul, ket ? el('small', {}, ket) : null), ...isi);
const stat = (lbl, nil, ket, warna) => { const s = el('div', { class: 'stat kaca' }, el('div', { class: 'lbl' }, lbl), el('div', { class: 'nil' }, nil), el('div', { class: 'ket', html: ket || '' })); s.style.setProperty('--warna', warna || '#8b5cf6'); return s; };
function mtd(ambil, idx = 0) { const t = tglAkhir(), d = +t.slice(8, 10), b = t.slice(0, 7), bl = daftarBulan(t, 2)[0]; let a = 0, z = 0;
  cabDipilih().forEach(c => { const h = ambil(S.data.cabang[c]) || {}; for (const [k, v] of Object.entries(h)) { if (k.slice(0, 7) === b && k <= t) a += v[idx] || 0; else if (k.slice(0, 7) === bl && +k.slice(8, 10) <= d) z += v[idx] || 0; } });
  return [a, z, d]; }
const ubahMTD = ([a, z, d]) => z ? ubah(a, z).replace('vs bulan lalu', 'vs tgl 1–' + d + ' bulan lalu') : '';
const ubah = (a, b) => { if (!b) return ''; const p = persen(a, b); return `<span class="${p >= 0 ? 'naik' : 'turun'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(1).replace('.', ',')}%</span> vs bulan lalu`; };

/* tabel bisa diurutkan + dicari */
function tabel(kolom, baris, o = {}) {
  const wrap = el('div'), tw = el('div', { class: 'tabel-wrap' }); let urut = o.urut ?? null, naik = false, q = '', tampil = 40;
  const hp = () => matchMedia('(max-width:700px)').matches, polos = h => String(h ?? '').replace(/<[^>]*>/g, '').trim();
  if (o.cari) { const i = el('input', { class: 'inp cari', placeholder: 'Cari…' }); i.oninput = () => { q = i.value.toLowerCase(); isi(); }; wrap.append(i, el('div', { style: 'height:10px' })); }
  if (!o.tanpaUrut && kolom.length > 2) { // HP: judul kolom disembunyikan, urutkan lewat pilihan ini
    const sel = el('select', { class: 'inp urut-hp' }, ...kolom.map((k, i) => el('option', { value: i }, 'Urutkan: ' + (k.j || 'Status'))));
    if (urut != null) sel.value = urut; sel.onchange = () => { urut = +sel.value; naik = false; isi(); };
    wrap.append(sel);
  }
  wrap.append(tw);
  function isi() {
    let b = baris.filter(r => !q || kolom.some(k => String(r[k.k] ?? '').toLowerCase().includes(q)));
    if (urut != null) { const k = kolom[urut].k; b = [...b].sort((x, y) => { const a = x[k], c = y[k]; const r = typeof a === 'number' ? a - c : String(a).localeCompare(String(c)); return naik ? r : -r; }); }
    const t = el('table'), th = el('tr');
    kolom.forEach((k, i) => th.append(el('th', { class: k.n ? 'n' : '', onclick: () => { if (o.tanpaUrut) return; naik = urut === i ? !naik : false; urut = i; isi(); } }, k.j + (urut === i ? (naik ? ' ▲' : ' ▼') : ''))));
    const tb = el('tbody'), maks = hp() ? Math.min(tampil, o.maks || 500) : (o.maks || 500); b.slice(0, maks).forEach(r => { const tr = el('tr', { class: (r._kelas || '') + (o.klik ? ' klik' : '') }); if (o.klik) tr.onclick = () => o.klik(r);
      kolom.forEach(k => { const h = k.f ? k.f(r[k.k], r) : esc(r[k.k]), td = el('td', { class: k.n ? 'n' : '', html: h }); td.dataset.l = k.j; const p = polos(h); if (!p || p === '-') td.dataset.kosong = 1; else if (p.length > 22) td.classList.add('lebar'); tr.append(td); }); tb.append(tr); });
    if (o.total) { const tr = el('tr', { class: 'total' }); kolom.forEach((k, i) => tr.append(el('td', { class: k.n ? 'n' : '', html: i === 0 ? 'Total' : k.n && k.jumlah !== false ? (k.f ? k.f(b.reduce((a, r) => a + (r[k.k] || 0), 0), {}) : fN(b.reduce((a, r) => a + (r[k.k] || 0), 0))) : '' }))); [...tr.children].forEach((td, i) => { td.dataset.l = kolom[i].j; if (!polos(td.innerHTML)) td.dataset.kosong = 1; }); tb.append(tr); }
    tw.innerHTML = ''; t.append(el('thead', {}, th), tb); tw.append(b.length ? t : el('div', { class: 'kosong' }, 'Tidak ada data'));
    if (hp() && b.length > maks) tw.append(el('button', { class: 'btn lagi', onclick: () => { tampil += 40; isi(); } }, 'Tampilkan lagi (' + fN(b.length - maks) + ' sisa)'));
  }
  isi(); return wrap;
}

/* ================= RINGKASAN ================= */
function vRingkasan(isi) {
  const bl = bulanPeriode(), jual = perBulan(d => d.jual?.h), beli = perBulan(d => d.beli?.h);
  const n = bl.length, ini = jual[n - 1], lalu = jual[n - 2];
  const lr = cabDipilih().map(c => S.data.cabang[c].lr || {});
  const laba = bl.map(b => lr.reduce((a, x) => { const r = x[b] || {}; return a + (r.pendapatan || 0) - (r.hpp || 0) - (r.beban || 0) + (r.lainMasuk || 0) - (r.lainKeluar || 0); }, 0));
  const pk = kasHari(tglAkhir()), kasMasuk = Object.values(pk).reduce((a, v) => a + v[0] + v[1] + v[2], 0);
  const piutang = cabDipilih().reduce((a, c) => a + (S.data.cabang[c].pelanggan || []).reduce((x, p) => x + (p.piutang || 0), 0), 0);
  const temuan = cabDipilih().reduce((a, c) => a + (S.data.cabang[c].temuan || []).filter(t => t.level === 'tinggi').length, 0);
  isi.append(el('div', { class: 'baris' },
    stat('Penjualan ' + fYM(bl[n - 1]), fRpS(ini), ubahMTD(mtd(d => d.jual?.h)), '#ec4899'),
    stat('Pembelian ' + fYM(bl[n - 1]), fRpS(beli[n - 1]), ubahMTD(mtd(d => d.beli?.h)), '#38bdf8'),
    stat((modeFaktur() ? 'Laba kotor ' : 'Laba bersih ') + fYM(bl[n - 1]), fRpS(laba[n - 1]), 'bulan lalu ' + fRpS(laba[n - 2]), '#34d399'),
    stat('Uang masuk kas & bank', fRpS(kasMasuk), fTgl(tglAkhir()), '#8b5cf6'),
    stat('Piutang pelanggan', fRpS(piutang), 'belum dibayar', '#fbbf24'),
    stat('Temuan penting', fN(temuan), temuan ? '<span class="turun">perlu dicek</span>' : '<span class="naik">aman</span>', temuan ? '#f87171' : '#34d399')));
  const p1 = panel('Penjualan vs Pembelian vs Laba', S.periode + ' bulan'); grafik(p1, bl.map(fYM), [{ label: 'Penjualan', data: jual, warna: '#f472b6' }, { label: 'Pembelian', data: beli, warna: '#38bdf8' }, { label: modeFaktur() ? 'Laba kotor' : 'Laba bersih', data: laba, warna: '#34d399', tipe: 'line' }]);
  const p2 = panel('Penjualan per cabang', 'bertumpuk'); grafik(p2, bl.map(fYM), perBulanCab(d => d.jual?.h).map(x => ({ label: x.c, data: x.d, warna: WARNA_CAB[x.c] })), { tumpuk: S.grafik === 'bar' });
  isi.append(el('div', { class: 'baris dua' }, p1, p2));
  const h = harian(d => d.jual?.h, 30), p3 = panel('Penjualan harian', '30 hari terakhir');
  grafik(p3, h.tg.map(fTglP), h.cab.map(x => ({ label: x.c, data: x.d, warna: WARNA_CAB[x.c] })), { tumpuk: S.grafik === 'bar' });
  isi.append(p3);
}

/* ================= PENJUALAN ================= */
// jual.h[tgl] = [nilai, faktur, qty, lunas/cash] tanpa penjualan ke cabang; jual.c[tgl] = [nilai, faktur] ke cabang (bukan omset)
function vPenjualan(isi) {
  const iN = S.net ? 3 : 0, lbl = S.net ? 'Penjualan cash' : 'Penjualan';
  const seg = el('div', { class: 'seg' }); [[false, 'Semua omset'], [true, 'Cash / lunas saja']].forEach(([v, l]) => seg.append(el('button', { class: S.net === v ? 'aktif' : '', onclick: () => { S.net = v; gambar(); } }, l)));
  isi.append(el('div', { class: 'panel kaca' }, el('div', { class: 'tgl-pil' }, seg, el('span', { class: 'info', style: 'margin:0' },
    S.net ? 'Hanya faktur yang lunas dan disetor ke kas kasir, kas kantor, atau transaksi A/B/C. Setoran ke Kas Bayar Utang dihitung tempo.' : 'Semua faktur ke pelanggan. Penjualan antar cabang tidak dihitung omset.'))));
  const bl = bulanPeriode(), jual = perBulan(d => d.jual?.h, iN), faktur = perBulan(d => d.jual?.h, 1), qty = perBulan(d => d.jual?.h, 2), cash = perBulan(d => d.jual?.h, 3), keCab = perBulan(d => d.jual?.c);
  const n = bl.length, tot = jual.reduce((a, b) => a + b, 0), totF = faktur.reduce((a, b) => a + b, 0);
  const h1 = harian(d => d.jual?.h, 1, iN), hariIni = h1.cab.reduce((a, x) => a + x.d[0], 0);
  const semua = perBulan(d => d.jual?.h);
  isi.append(el('div', { class: 'baris' },
    stat(lbl + ' ' + fTgl(h1.tg[0]), fRpS(hariIni), 'hari data terakhir', '#ec4899'),
    stat(lbl + ' ' + fYM(bl[n - 1]), fRpS(jual[n - 1]), ubahMTD(mtd(d => d.jual?.h, iN)), '#a78bfa'),
    stat('Total ' + S.periode + ' bulan', fRpS(tot), fN(totF) + ' faktur', '#38bdf8'),
    stat('Cash / lunas', (semua[n - 1] ? (cash[n - 1] / semua[n - 1] * 100).toFixed(0) : 0) + '%', fRpS(cash[n - 1]) + ' dari ' + fRpS(semua[n - 1]) + ' bulan ini', '#34d399'),
    stat('Ke cabang (bukan omset)', fRpS(keCab[n - 1]), fYM(bl[n - 1]) + ' · ' + S.periode + ' bln ' + fRpS(keCab.reduce((a, b) => a + b, 0)), '#94a3b8')));
  const p1 = panel(lbl + ' per bulan', 'nilai & jumlah faktur');
  grafik(p1, bl.map(fYM), [...perBulanCab(d => d.jual?.h, iN).map(x => ({ label: x.c, data: x.d, warna: WARNA_CAB[x.c] })), { label: 'Faktur', data: faktur, tipe: 'line', sumbu: 'y2', warna: '#fbbf24' }], { tumpuk: S.grafik === 'bar' });
  const h = harian(d => d.jual?.h, 31, iN), p2 = panel(lbl + ' harian', '31 hari');
  grafik(p2, h.tg.map(fTglP), h.cab.map(x => ({ label: x.c, data: x.d, warna: WARNA_CAB[x.c] })), { tumpuk: S.grafik === 'bar' });
  isi.append(el('div', { class: 'baris dua' }, p1, p2));
  const g = (c, t, i) => (S.data.cabang[c].jual?.h?.[t] || [])[i] || 0;
  const rows = h.tg.slice().reverse().map(t => { const r = { t }; let s = 0; cabDipilih().forEach(c => { const v = g(c, t, iN); r[c] = v; s += v; }); r.tot = s;
    r.f = cabDipilih().reduce((a, c) => a + g(c, t, 1), 0); r.q = cabDipilih().reduce((a, c) => a + g(c, t, 2), 0); r.kc = cabDipilih().reduce((a, c) => a + ((S.data.cabang[c].jual?.c?.[t] || [])[0] || 0), 0); return r; });
  const adaQ = rows.some(r => r.q);
  isi.append(panel('Rincian ' + lbl.toLowerCase() + ' harian', 'klik judul kolom untuk mengurutkan', tabel([{ k: 't', j: 'Tanggal', f: fTgl }, ...cabDipilih().map(c => ({ k: c, j: c, n: 1, f: fRp })), { k: 'tot', j: 'Total', n: 1, f: fRp }, { k: 'f', j: 'Faktur', n: 1 },
    ...(adaQ ? [{ k: 'q', j: 'Qty', n: 1, f: fN }] : []), { k: 'kc', j: 'Ke cabang', n: 1, f: v => v ? fRp(v) : '' }], rows, { total: 1 })));
  const brg = {}; cabDipilih().forEach(c => (S.data.cabang[c].barang || []).forEach(b => { const x = brg[b.k] ||= { k: b.k, n: b.n, q: 0, v: 0 }; x.q += b.q; x.v += b.v; }));
  if (Object.keys(brg).length) isi.append(panel('Barang terlaris ke pelanggan', '3 bulan terakhir', tabel([{ k: 'k', j: 'Kode' }, { k: 'n', j: 'Nama barang' }, { k: 'q', j: 'Qty', n: 1, f: fN }, { k: 'v', j: 'Nilai', n: 1, f: fRp }], Object.values(brg), { cari: 1, urut: 3, maks: 200 })));
}

/* ================= PIUTANG ================= */
const KEL_PIUTANG = [['belum', 'Belum jatuh tempo', '#34d399'], ['t30', 'Telat 1–30 hari', '#fbbf24'], ['t30p', 'Telat > 30 hari', '#f87171']];
function kelPiutang(jt, hari) { if (!jt || jt >= hari) return 'belum'; return hariAntara(jt, hari) <= 30 ? 't30' : 't30p'; }
const hariAntara = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
function vPiutang(isi) {
  const hari = tglAkhir(), semua = [];
  cabDipilih().forEach(c => (S.data.cabang[c].piutang || []).filter(p => !p.cabang).forEach(p => semua.push({ ...p, cab: c, kel: kelPiutang(p.jt, hari), telat: p.jt && p.jt < hari ? hariAntara(p.jt, hari) : 0 })));
  const tanpa = cabDipilih().filter(c => !(S.data.cabang[c].piutang || []).some(p => !p.cabang));
  const blm = tanpa.filter(c => S.data.cabang[c].dasar), nol = tanpa.filter(c => !S.data.cabang[c].dasar);
  if (!semua.length) { isi.append(panel('Piutang pelanggan', '', el('div', { class: 'kosong' }, [nol.length ? nol.join(', ') + ': semua faktur lunas' : '', blm.length ? blm.join(', ') + ': data sisa faktur belum ada' : ''].filter(Boolean).join(' · ')))); return; }
  const tot = semua.reduce((a, p) => a + p.sisa, 0), sk = k => semua.filter(p => p.kel === k).reduce((a, p) => a + p.sisa, 0);
  isi.append(el('div', { class: 'baris' }, stat('Total piutang', fRpS(tot), fN(semua.length) + ' faktur · ' + fN(new Set(semua.map(p => p.pl)).size) + ' pelanggan', '#a78bfa'),
    ...KEL_PIUTANG.map(([k, l, w]) => stat(l, fRpS(sk(k)), (tot ? (sk(k) / tot * 100).toFixed(0) : 0) + '% · ' + fN(semua.filter(p => p.kel === k).length) + ' faktur', w))));
  // per pelanggan
  const pp = {}; semua.forEach(p => { const x = pp[p.pl + '|' + p.cab] ||= { pl: p.pl, cab: p.cab, belum: 0, t30: 0, t30p: 0, tot: 0, n: 0, telat: 0, list: [] }; x[p.kel] += p.sisa; x.tot += p.sisa; x.n++; x.telat = Math.max(x.telat, p.telat); x.list.push(p); });
  const daftar = Object.values(pp);
  const top = daftar.slice().sort((a, b) => b.tot - a.tot).slice(0, 12), pG = panel('Pelanggan piutang terbesar', 'per kelompok umur');
  grafik(pG, top.map(p => p.pl.length > 16 ? p.pl.slice(0, 15) + '…' : p.pl), KEL_PIUTANG.map(([k, l, w]) => ({ label: l, warna: w, data: top.map(p => p[k]) })), { tipe: 'bar', tumpuk: true });
  const pD = panel('Komposisi umur piutang', 'global'); grafik(pD, KEL_PIUTANG.map(x => x[1]), [{ label: 'Sisa piutang', data: KEL_PIUTANG.map(([k]) => sk(k)), warna: '#a78bfa' }], { tipe: 'bar' });
  isi.append(el('div', { class: 'baris dua' }, pG, pD));
  const fz = v => v ? fRp(v) : '';
  isi.append(panel('Piutang per pelanggan', 'klik baris untuk melihat fakturnya', tabel([{ k: 'pl', j: 'Pelanggan' }, { k: 'cab', j: 'Cabang' }, { k: 'n', j: 'Faktur', n: 1 }, { k: 'belum', j: 'Belum jatuh tempo', n: 1, f: fz }, { k: 't30', j: 'Telat 1–30', n: 1, f: fz }, { k: 't30p', j: 'Telat > 30', n: 1, f: fz }, { k: 'tot', j: 'Total', n: 1, f: fRp }, { k: 'telat', j: 'Telat terlama (hari)', n: 1, jumlah: false }],
    daftar, { cari: 1, urut: 6, total: 1, klik: r => { const w = el('div'); w.append(el('h3', {}, r.pl), el('p', { class: 'info' }, r.cab + ' · ' + fN(r.n) + ' faktur · ' + fRp(r.tot)),
      tabel([{ k: 'no', j: 'No. faktur' }, { k: 't', j: 'Tanggal', f: fTgl }, { k: 'jt', j: 'Jatuh tempo', f: fTgl }, { k: 'telat', j: 'Telat', n: 1, jumlah: false }, { k: 'nilai', j: 'Nilai', n: 1, f: fRp }, { k: 'sisa', j: 'Sisa', n: 1, f: fRp }], r.list, { urut: 1, total: 1 })); alertKaca(w); } })));
}

/* ================= PEMBELIAN ================= */
function vPembelian(isi) {
  const bl = bulanPeriode(), beli = perBulan(d => d.beli?.h), f = perBulan(d => d.beli?.h, 1), n = bl.length;
  const hutang = cabDipilih().reduce((a, c) => a + (S.data.cabang[c].pemasok || []).reduce((x, p) => x + (p.hutang || 0), 0), 0);
  isi.append(el('div', { class: 'baris' },
    stat('Pembelian ' + fYM(bl[n - 1]), fRpS(beli[n - 1]), ubahMTD(mtd(d => d.beli?.h)), '#38bdf8'),
    stat('Total ' + S.periode + ' bulan', fRpS(beli.reduce((a, b) => a + b, 0)), fN(f.reduce((a, b) => a + b, 0)) + ' faktur', '#a78bfa'),
    stat('Hutang ke pemasok', fRpS(hutang), 'belum dibayar', '#fbbf24')));
  const p1 = panel('Pembelian per bulan', S.periode + ' bulan'); grafik(p1, bl.map(fYM), perBulanCab(d => d.beli?.h).map(x => ({ label: x.c, data: x.d, warna: WARNA_CAB[x.c] })), { tumpuk: S.grafik === 'bar' });
  const pm = gabungPihak('pemasok'), top = pm.slice(0, 8), p2 = panel('Pemasok terbesar', S.periode + ' bulan');
  grafik(p2, bl.map(fYM), top.map((p, i) => ({ label: p.n.slice(0, 22), data: bl.map(b => (p.b[b] || [0])[0]), warna: WARNA[i] })), { tumpuk: S.grafik === 'bar' });
  isi.append(el('div', { class: 'baris dua' }, p1, p2));
  isi.append(panel('Daftar pemasok', 'klik baris untuk grafik per bulan', tabel([{ k: 'n', j: 'Pemasok' }, { k: 'cab', j: 'Cabang' }, { k: 'tot', j: 'Total', n: 1, f: fRp }, { k: 'fk', j: 'Faktur', n: 1 }, { k: 'hutang', j: 'Hutang', n: 1, f: fRp }, { k: 'akhir', j: 'Terakhir', f: fTgl }], pm, { cari: 1, urut: 2, total: 1, klik: r => detailPihak(r, 'Pembelian') })));
}
function gabungPihak(jenis) {
  const bl = bulanPeriode(), m = {};
  cabDipilih().forEach(c => (S.data.cabang[c][jenis] || []).filter(p => jenis !== 'pelanggan' || !p.cabang).forEach(p => {
    const k = p.n.trim().toUpperCase(), x = m[k] ||= { n: p.n, b: {}, cabs: new Set(), piutang: 0, hutang: 0, akhir: '', lv: p.lv || '' };
    x.cabs.add(c); x.piutang += p.piutang || 0; x.hutang += p.hutang || 0; if ((p.akhir || '') > x.akhir) x.akhir = p.akhir;
    for (const [b, v] of Object.entries(p.b || {})) { const y = x.b[b] ||= [0, 0, 0]; v.forEach((z, i) => y[i] += z || 0); }
  }));
  return Object.values(m).map(x => { x.cab = [...x.cabs].join(', '); x.tot = bl.reduce((a, b) => a + ((x.b[b] || [])[0] || 0), 0); x.fk = bl.reduce((a, b) => a + ((x.b[b] || [])[1] || 0), 0);
    x.q = bl.reduce((a, b) => a + ((x.b[b] || [])[2] || 0), 0); return x; }).filter(x => x.tot || x.piutang || x.hutang).sort((a, b) => b.tot - a.tot);
}
function detailPihak(p, jenis) {
  const bl = bulanPeriode(), w = el('div');
  w.append(el('h3', {}, p.n), el('p', { class: 'info' }, jenis + ' ' + S.periode + ' bulan · ' + p.cab));
  S.charts.push(null);
  const box = el('div'); w.append(box); alertKaca(w);
  grafik(box, bl.map(fYM), [{ label: 'Nilai', data: bl.map(b => (p.b[b] || [])[0] || 0), warna: '#f472b6' }, { label: 'Faktur', data: bl.map(b => (p.b[b] || [])[1] || 0), tipe: 'line', sumbu: 'y2', warna: '#fbbf24' }]);
  w.append(tabel([{ k: 'b', j: 'Bulan', f: fYM }, { k: 'v', j: 'Nilai', n: 1, f: fRp }, { k: 'f', j: 'Faktur', n: 1 }, { k: 'q', j: 'Qty', n: 1, f: fN }], bl.slice().reverse().map(b => ({ b, v: (p.b[b] || [])[0] || 0, f: (p.b[b] || [])[1] || 0, q: (p.b[b] || [])[2] || 0 })), { total: 1 }));
  S.charts = S.charts.filter(Boolean);
}

/* ================= PELANGGAN ================= */
function vPelanggan(isi) {
  const bl = bulanPeriode(), pl = gabungPihak('pelanggan'), n = bl.length;
  const aktifIni = pl.filter(p => (p.b[bl[n - 1]] || [])[0] > 0).length, aktifLalu = pl.filter(p => (p.b[bl[n - 2]] || [])[0] > 0).length;
  const tidurM = pl.filter(p => (p.b[bl[n - 1]] || [])[0] === undefined && (p.b[bl[n - 2]] || [])[0] > 0 && (p.b[bl[n - 3]] || [])[0] > 0);
  const piut = pl.reduce((a, p) => a + p.piutang, 0), tot = pl.reduce((a, p) => a + p.tot, 0);
  const top10 = pl.slice(0, 10).reduce((a, p) => a + p.tot, 0);
  isi.append(el('div', { class: 'baris' },
    stat('Pelanggan aktif ' + fYM(bl[n - 1]), fN(aktifIni), ubah(aktifIni, aktifLalu), '#a78bfa'),
    stat('Total pelanggan ' + S.periode + ' bln', fN(pl.length), fRpS(tot) + ' penjualan', '#38bdf8'),
    stat('Porsi 10 pelanggan teratas', (tot ? top10 / tot * 100 : 0).toFixed(1).replace('.', ',') + '%', 'dari total penjualan', '#ec4899'),
    stat('Berhenti belanja bulan ini', fN(tidurM.length), 'rutin 2 bulan, bulan ini belum', tidurM.length ? '#f87171' : '#34d399'),
    ...(S.peran === 'gudang' ? [] : [stat('Piutang pelanggan', fRpS(piut), 'belum dibayar', '#fbbf24')])));
  const top = pl.slice(0, 8), p1 = panel('10 pelanggan teratas', S.periode + ' bulan');
  grafik(p1, pl.slice(0, 10).map(p => p.n.length > 16 ? p.n.slice(0, 15) + '…' : p.n), [{ label: 'Penjualan', data: pl.slice(0, 10).map(p => p.tot), warna: '#a78bfa' }], { tipe: 'bar' });
  const p2 = panel('Tren pelanggan teratas', 'per bulan');
  grafik(p2, bl.map(fYM), top.map((p, i) => ({ label: p.n.slice(0, 20), data: bl.map(b => (p.b[b] || [])[0] || 0), warna: WARNA[i] })), { tipe: 'line' });
  isi.append(el('div', { class: 'baris dua' }, p1, p2));
  const kol = [{ k: 'n', j: 'Pelanggan' }, { k: 'cab', j: 'Cabang' }, { k: 'tot', j: 'Penjualan', n: 1, f: fRp }, { k: 'fk', j: 'Faktur', n: 1 }, { k: 'q', j: 'Cash/lunas', n: 1, f: fRp },
    { k: 'tren', j: 'Tren', n: 1, jumlah: false, f: v => v == null ? '-' : `<span class="${v >= 0 ? 'naik' : 'turun'}">${v >= 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(0)}%</span>` },
    { k: 'akhir', j: 'Belanja terakhir', f: fTgl }];
  if (S.peran !== 'gudang') kol.splice(5, 0, { k: 'piutang', j: 'Piutang', n: 1, f: fRp });
  if (pl.some(p => p.lv)) kol.splice(2, 0, { k: 'lv', j: 'Level harga', f: v => v ? 'HJ ' + v : '' });
  const h = Math.floor(n / 2);
  pl.forEach(p => { const a = bl.slice(h).reduce((s, b) => s + ((p.b[b] || [])[0] || 0), 0) / (n - h), z = bl.slice(0, h).reduce((s, b) => s + ((p.b[b] || [])[0] || 0), 0) / (h || 1); p.tren = n > 1 && z ? persen(a, z) : null; });
  isi.append(panel('Performa pelanggan', 'tren = rata-rata paruh akhir vs paruh awal periode · klik baris untuk detail', tabel(kol, pl, { cari: 1, urut: 2, total: 1, klik: r => detailPihak(r, 'Penjualan') })));
}

/* ================= KAS & BANK HARIAN (Supervisor) ================= */
// Saldo Accurate tidak sesuai saldo nyata (bayar pemasok kadang pakai kas cabang lain), jadi yang dilacak: uang MASUK & KELUAR per hari.
// kas.h[tgl][akun] = [penjualan cash, pelunasan, masuk lain, keluar, mutasi masuk antar kas, mutasi keluar antar kas]
const JENIS_KAS = { kasir: 'Kas Kasir', kantor: 'Kas Kantor', bca: 'BCA (Transaksi A)', bni: 'BNI (Transaksi B)', bri: 'BRI (Transaksi C)', bayarutang: 'Kas Bayar Utang', tempo: 'Tempo', lain: 'Kas lain' };
const URUT_KAS = ['kasir', 'kantor', 'bca', 'bni', 'bri', 'bayarutang', 'lain'];
const KELAS_KAS = { kasir: 'b-kasir', kantor: 'b-kasir', bca: 'b-bca', bni: 'b-bni', bri: 'b-bri', bayarutang: 'b-pulang', lain: 'b-lain' };
function kasHari(t) { // jumlah per jenis kas untuk tanggal t
  const per = {}; cabDipilih().forEach(c => { const d = S.data.cabang[c], h = d.kas?.h?.[t] || {};
    (d.kas?.akun || []).forEach(a => { const v = h[a.no] || [0, 0, 0, 0, 0, 0], x = per[a.jenis] ||= [0, 0, 0, 0, 0, 0]; v.forEach((z, i) => x[i] += z || 0); }); });
  return per;
}
function vKas(isi) {
  S.tglKas = S.tglKas && S.tglKas <= tglAkhir() ? S.tglKas : tglAkhir();
  const t = S.tglKas, inp = el('input', { type: 'date', class: 'pil', value: t, max: tglAkhir() });
  inp.onchange = () => { S.tglKas = inp.value; gambar(); };
  const geser = n => { S.tglKas = tambahHari(S.tglKas, n); if (S.tglKas > tglAkhir()) S.tglKas = tglAkhir(); gambar(); };
  isi.append(el('div', { class: 'panel kaca' }, el('div', { class: 'tgl-pil' }, el('b', {}, 'Tanggal:'), el('button', { class: 'btn', onclick: () => geser(-1) }, '‹'), inp, el('button', { class: 'btn', onclick: () => geser(1) }, '›'), el('button', { class: 'btn', onclick: () => { S.tglKas = tglAkhir(); gambar(); } }, 'Hari terakhir')),
    el('p', { class: 'info', style: 'margin:10px 0 0' }, modeFaktur() ? 'Uang masuk dari faktur penjualan per akun setor (Kas Kasir, Kantor, BCA = Transaksi A, BNI = B, BRI = C). Saldo Accurate tidak dipakai.' : 'Yang dihitung uang masuk & keluar hari itu, bukan saldo Accurate (saldo Accurate tidak sama dengan saldo nyata). Mutasi antar kas (mis. kasir ke kas kecil) dipisah supaya tidak terhitung dua kali.')));
  const per = kasHari(t);
  let jualHari = 0, cashHari = 0, pulang = 0;
  cabDipilih().forEach(c => { const d = S.data.cabang[c], js = d.jual?.h?.[t] || []; jualHari += js[0] || 0; cashHari += js[3] || 0; (d.pulang || []).filter(p => p.t === t).forEach(p => pulang += p.nilai); });
  const masukLuar = Object.values(per).reduce((a, v) => a + v[0] + v[1] + v[2], 0);
  const setor = {}; cabDipilih().forEach(c => Object.entries(S.data.cabang[c].jual?.s?.[t] || {}).forEach(([j, v]) => setor[j] = (setor[j] || 0) + v));
  const NM_SETOR = { kasir: 'Kasir', kantor: 'Kantor', bca: 'BCA', bni: 'BNI', bri: 'BRI', lain: 'Lain', bayarutang: 'Kas Bayar Utang', tempo: 'Tempo (Kas Bayar Utang)', kredit: 'Tanpa akun setor' };
  const kartu = el('div', { class: 'baris' });
  const kJual = el('div', { class: 'bank-kartu' }, el('div', { class: 'nm' }, 'Penjualan hari ini'), el('div', { class: 'sal' }, fRp(jualHari)),
    el('div', { class: 'mk', style: 'flex-wrap:wrap;gap:4px 12px' }, ...Object.entries(setor).sort((a, b) => b[1] - a[1]).map(([j, v]) => el('span', {}, (NM_SETOR[j] || j) + ' ' + fRpS(v)))));
  kJual.style.background = 'linear-gradient(135deg,#db2777,#7c3aed)'; kartu.append(kJual);
  const kMasuk = el('div', { class: 'bank-kartu' }, el('div', { class: 'nm' }, 'Total uang masuk'), el('div', { class: 'sal' }, fRp(masukLuar)), el('div', { class: 'mk' }, 'cash ' + fRpS(cashHari) + ' dari penjualan'));
  kMasuk.style.background = 'linear-gradient(135deg,#059669,#0ea5e9)'; kartu.append(kMasuk);
  URUT_KAS.filter(j => ['kasir', 'bca', 'bni', 'bri'].includes(j) || (per[j] && per[j].some(Boolean))).forEach(j => { const v = per[j] || [0, 0, 0, 0, 0, 0];
    kartu.append(el('div', { class: 'bank-kartu ' + KELAS_KAS[j] }, el('div', { class: 'nm' }, JENIS_KAS[j]), el('div', { class: 'sal' }, '↓ ' + fRp(v[0] + v[1] + v[2])),
      el('div', { class: 'mk', style: 'flex-wrap:wrap;gap:2px 12px' }, v[0] ? el('span', {}, 'jual ' + fRpS(v[0])) : null, v[1] ? el('span', {}, 'pelunasan ' + fRpS(v[1])) : null, v[2] ? el('span', {}, 'lain ' + fRpS(v[2])) : null,
        v[3] ? el('span', {}, '↑ keluar ' + fRpS(v[3])) : null, v[4] ? el('span', {}, '⇄ terima ' + fRpS(v[4])) : null, v[5] ? el('span', {}, '⇄ pindah ' + fRpS(v[5])) : null))); });
  const kP = el('div', { class: 'bank-kartu b-pulang' }, el('div', { class: 'nm' }, 'Bawa duit pulang'), el('div', { class: 'sal' }, fRp(pulang)), el('div', { class: 'mk' }, 'keterangan "bawa pulang" di Accurate'));
  if (!modeFaktur()) kartu.append(kP); isi.append(kartu);
  // tabel per cabang per akun
  const rows = []; cabDipilih().forEach(c => { const d = S.data.cabang[c], h = d.kas?.h?.[t] || {};
    (d.kas?.akun || []).forEach(a => { const v = h[a.no]; if (!v) return; rows.push({ cab: c, akun: a.no + ' ' + a.nama, jenis: JENIS_KAS[a.jenis] || a.jenis, jual: v[0], lunas: v[1], lain: v[2], masuk: v[0] + v[1] + v[2], keluar: v[3], mm: v[4], mk: v[5] }); }); });
  const fz = v => v ? fRp(v) : '';
  const kolAkun = modeFaktur() ? [{ k: 'cab', j: 'Cabang' }, { k: 'akun', j: 'Akun setor' }, { k: 'jenis', j: 'Jenis' }, { k: 'jual', j: 'Penjualan masuk', n: 1, f: fz }] : [{ k: 'cab', j: 'Cabang' }, { k: 'akun', j: 'Akun' }, { k: 'jual', j: 'Penjualan', n: 1, f: fz }, { k: 'lunas', j: 'Pelunasan', n: 1, f: fz }, { k: 'lain', j: 'Masuk lain', n: 1, f: fz },
    { k: 'masuk', j: 'Total masuk', n: 1, f: fz }, { k: 'keluar', j: 'Keluar', n: 1, f: fz }, { k: 'mm', j: 'Terima dari kas lain', n: 1, f: fz }, { k: 'mk', j: 'Pindah ke kas lain', n: 1, f: fz }];
  isi.append(panel(modeFaktur() ? 'Uang masuk per akun setor' : 'Uang masuk & keluar per akun', fTgl(t), rows.length ? tabel(kolAkun, rows, { total: 1 }) : el('div', { class: 'kosong' }, 'Tidak ada transaksi kas tanggal ini')));
  // rincian selain penjualan
  const kr = []; cabDipilih().forEach(c => (S.data.cabang[c].kasRinci || []).filter(x => x.t === t).forEach(x => kr.push({ ...x, cab: c, masuk: x.jml > 0 ? x.jml : 0, keluar: x.jml < 0 ? -x.jml : 0 })));
  if (cabDipilih().some(c => S.data.cabang[c].kasRinci)) isi.append(panel('Rincian selain penjualan', fTgl(t) + ' · mutasi antar kas, bawa pulang, kasbon, biaya, pelunasan',
    kr.length ? tabel([{ k: 'cab', j: 'Cabang' }, { k: 'akun', j: 'Akun' }, { k: 'ket', j: 'Keterangan' }, { k: 'lawan', j: 'Lawan akun' }, { k: 'masuk', j: 'Masuk', n: 1, f: fz }, { k: 'keluar', j: 'Keluar', n: 1, f: fz }, { k: 'user', j: 'User' }], kr, { total: 1, cari: 1 }) : el('div', { class: 'kosong' }, 'Tidak ada')));
  // tren 30 hari: uang masuk per jenis
  const tg = []; for (let i = 29; i >= 0; i--) tg.push(tambahHari(t, -i));
  const hs = tg.map(kasHari), WK = { kasir: '#c084fc', kantor: '#a78bfa', bca: '#38bdf8', bni: '#fb923c', bri: '#60a5fa', bayarutang: '#f472b6', lain: '#94a3b8' };
  const seri = URUT_KAS.map(j => ({ label: JENIS_KAS[j], warna: WK[j], data: hs.map(p => p[j] ? p[j][0] + p[j][1] + p[j][2] : 0) })).filter(x => x.data.some(Boolean));
  const p1 = panel('Uang masuk per hari', '30 hari s/d ' + fTglP(t)); grafik(p1, tg.map(fTglP), seri, { tumpuk: S.grafik === 'bar' });
  const pl = []; cabDipilih().forEach(c => (S.data.cabang[c].pulang || []).filter(p => p.t <= t && p.t > tambahHari(t, -31)).forEach(p => pl.push({ ...p, cab: c })));
  const p2 = panel('Bawa duit pulang', '31 hari s/d ' + fTglP(t), pl.length ? tabel([{ k: 't', j: 'Tanggal', f: fTgl }, { k: 'cab', j: 'Cabang' }, { k: 'ket', j: 'Keterangan' }, { k: 'nilai', j: 'Nilai', n: 1, f: fRp }], pl, { urut: 0, total: 1 }) : el('div', { class: 'kosong' }, 'Tidak ada'));
  isi.append(modeFaktur() ? p1 : el('div', { class: 'baris dua' }, p1, p2));
  // tabel harian 31 hari
  const hr = tg.slice().reverse().map((x, i) => { const p = hs[hs.length - 1 - i], r = { t: x }; URUT_KAS.forEach(j => r[j] = p[j] ? p[j][0] + p[j][1] + p[j][2] : 0); r.tot = URUT_KAS.reduce((a, j) => a + r[j], 0);
    r.pulang = cabDipilih().reduce((a, c) => a + (S.data.cabang[c].pulang || []).filter(q => q.t === x).reduce((s, q) => s + q.nilai, 0), 0); return r; }).filter(r => r.tot || r.pulang);
  const jAda = URUT_KAS.filter(j => hr.some(r => r[j]));
  isi.append(panel('Uang masuk harian', '30 hari', tabel([{ k: 't', j: 'Tanggal', f: fTgl }, ...jAda.map(j => ({ k: j, j: JENIS_KAS[j], n: 1, f: fz })), { k: 'tot', j: 'Total masuk', n: 1, f: fRp }, ...(modeFaktur() ? [] : [{ k: 'pulang', j: 'Bawa pulang', n: 1, f: fz }])], hr, { total: 1 })));
}

/* ================= CEK BALIK BULANAN (mode faktur) ================= */
function cekBalikFaktur(isi, c, d) {
  const nbs = d.neracaBanding || [];
  if (!nbs.length) { isi.append(panel('Cek balik bulanan ' + c, '', el('p', { class: 'info' }, 'Omset, jumlah faktur, dan pembelian tiap bulan yang sudah tutup dicatat sekali (mulai ' + fTgl(d.arsipMulai) + '), lalu dibandingkan setiap data baru masuk. Kalau ada faktur diinput mundur, diedit, atau dihapus di bulan lalu, angkanya berubah dan muncul merah di sini.'))); return; }
  const rows = [], beda = [];
  nbs.forEach(nb => nb.baris.forEach(b => { const r = { bulan: nb.bulan, dicatat: nb.dicatat, nama: b.nama, tercatat: b.tercatat, sekarang: b.sekarang, selisih: b.sekarang - b.tercatat, _kelas: Math.abs(b.sekarang - b.tercatat) >= 1 ? 'merah' : '' }; rows.push(r); if (r._kelas) beda.push(r); }));
  const p = panel('Cek balik bulanan ' + c, beda.length ? beda.length + ' angka berubah sejak dicatat' : '✓ Semua bulan yang sudah tutup tidak berubah',
    tabel([{ k: 'bulan', j: 'Bulan', f: fYM }, { k: 'nama', j: 'Angka' }, { k: 'dicatat', j: 'Dicatat', f: fTgl }, { k: 'tercatat', j: 'Waktu dicatat', n: 1, f: v => fN(v) }, { k: 'sekarang', j: 'Sekarang', n: 1, f: v => fN(v) },
      { k: 'selisih', j: 'Selisih', n: 1, jumlah: false, f: v => Math.abs(v) < 1 ? '✓' : `<span class="turun">${fN(v)}</span>` }], rows, { tanpaUrut: 1 }));
  if (beda.length) p.classList.add('alarm');
  isi.append(p);
}

/* ================= NERACA ================= */
function vNeraca(isi) {
  cabDipilih().forEach(c => {
    const d = S.data.cabang[c], n = d.neraca; if (!n) { if (d.sumber === 'faktur') cekBalikFaktur(isi, c, d); return; }
    const judul = { aset: 'ASET', kewajiban: 'KEWAJIBAN', modal: 'MODAL' }, tot = { aset: 0, kewajiban: 0, modal: 0 };
    const rows = [];
    ['aset', 'kewajiban', 'modal'].forEach(tp => {
      rows.push({ nama: judul[tp], saldo: null, _kelas: 'induk' });
      const grup = [...new Set(n.baris.filter(b => b.tipe === tp).map(b => b.grup || ''))];
      grup.forEach(g => {
        const bs = n.baris.filter(b => b.tipe === tp && (b.grup || '') === g), sub = bs.reduce((a, b) => a + b.saldo, 0);
        if (grup.length > 1 || g) rows.push({ nama: '  ' + g, saldo: sub, _kelas: 'induk' });
        bs.forEach(b => rows.push({ nama: '     ' + (b.no ? b.no + ' ' : '') + b.nama, saldo: b.saldo, _kelas: b.saldo < 0 && tp === 'aset' && !/akumulasi/i.test(g) ? 'merah' : '' }));
        tot[tp] += sub;
      });
      rows.push({ nama: 'Total ' + judul[tp], saldo: tot[tp], _kelas: 'total' });
    });
    const selisih = tot.aset - tot.kewajiban - tot.modal;
    const p = panel('Neraca ' + c, 'per ' + fTgl(n.tgl), el('div', { class: 'baris' },
      stat('Total aset', fRpS(tot.aset), '', '#34d399'), stat('Kewajiban', fRpS(tot.kewajiban), '', '#fbbf24'),
      stat('Modal + laba', fRpS(tot.modal), Math.abs(selisih) > 1 ? '<span class="turun">tidak seimbang ' + fRp(selisih) + '</span>' : '<span class="naik">✓ seimbang</span>', '#a78bfa')),
      el('p', { class: 'info', style: 'margin:12px 0' }, 'Catatan: saldo kas & bank di Accurate tidak sama dengan saldo nyata (pembayaran pemasok kadang memakai kas cabang lain). Neraca ini dipakai untuk cek balik perubahan angka, bukan untuk menghitung uang di laci/bank.'),
      tabel([{ k: 'nama', j: 'Akun' }, { k: 'saldo', j: 'Saldo', n: 1, f: v => v == null ? '' : fRp(v) }], rows, { tanpaUrut: 1 }));
    isi.append(p);
    // cek balik: saldo akhir bulan yang dicatat saat bulan itu baru ditutup vs saldo bulan itu sekarang
    const nbs = d.neracaBanding || [];
    if (!nbs.length) isi.append(panel('Cek balik neraca ' + c, '', el('p', { class: 'info' }, 'Saldo akhir bulan yang sudah ditutup dicatat sekali, lalu dibandingkan setiap data baru masuk. Perbandingan pertama muncul setelah data berikutnya diambil.')));
    nbs.forEach(nb => {
      const beda = nb.baris;
      const pb = panel('Cek balik neraca ' + c + ' akhir ' + fYM(nb.bulan), 'dicatat ' + fTgl(nb.dicatat) + ' vs sekarang',
        beda.length ? tabel([{ k: 'nama', j: 'Akun' }, { k: 'tercatat', j: 'Tercatat dulu', n: 1, f: fRp }, { k: 'sekarang', j: 'Sekarang', n: 1, f: fRp }, { k: 'selisih', j: 'Selisih', n: 1, f: v => `<span class="${v >= 0 ? 'naik' : 'turun'}">${fRp(v)}</span>` }],
          beda.map(b => ({ nama: b.no + ' ' + b.nama, tercatat: b.tercatat, sekarang: b.sekarang, selisih: b.sekarang - b.tercatat })), { urut: 3 })
          : el('div', { class: 'kosong' }, '✓ Saldo akhir ' + fYM(nb.bulan) + ' tidak berubah sejak dicatat ' + fTgl(nb.dicatat)));
      if (beda.length) pb.classList.add('alarm');
      isi.append(pb);
    });
  });
  if (!isi.children.length) isi.append(panel('Neraca', '', el('div', { class: 'kosong' }, 'Belum ada data neraca')));
}

/* ================= LABA RUGI ================= */
function vLabaRugi(isi) {
  if (modeFaktur()) return vLabaFaktur(isi);
  const bl = bulanPeriode(), sum = k => bl.map(b => cabDipilih().reduce((a, c) => a + ((S.data.cabang[c].lr || {})[b]?.[k] || 0), 0));
  const pd = sum('pendapatan'), hpp = sum('hpp'), bb = sum('beban'), lm = sum('lainMasuk'), lk = sum('lainKeluar');
  const kotor = pd.map((v, i) => v - hpp[i]), bersih = kotor.map((v, i) => v - bb[i] + lm[i] - lk[i]), n = bl.length;
  isi.append(el('div', { class: 'baris' },
    stat('Pendapatan ' + fYM(bl[n - 1]), fRpS(pd[n - 1]), ubah(pd[n - 1], pd[n - 2]), '#ec4899'),
    stat('Laba kotor', fRpS(kotor[n - 1]), 'margin ' + (pd[n - 1] ? (kotor[n - 1] / pd[n - 1] * 100).toFixed(1).replace('.', ',') : 0) + '%', '#a78bfa'),
    stat('Beban usaha', fRpS(bb[n - 1]), ubah(bb[n - 1], bb[n - 2]), '#fbbf24'),
    stat('Laba bersih', fRpS(bersih[n - 1]), ubah(bersih[n - 1], bersih[n - 2]), '#34d399')));
  const p = panel('Laba rugi per bulan', S.periode + ' bulan');
  grafik(p, bl.map(fYM), [{ label: 'Pendapatan', data: pd, warna: '#f472b6' }, { label: 'HPP', data: hpp, warna: '#818cf8' }, { label: 'Beban', data: bb, warna: '#fbbf24' }, { label: 'Laba bersih', data: bersih, tipe: 'line', warna: '#34d399' }]);
  isi.append(p);
  const rows = [['Pendapatan', pd], ['Harga pokok penjualan', hpp], ['Laba kotor', kotor], ['Beban usaha', bb], ['Pendapatan lain', lm], ['Beban lain', lk], ['Laba bersih', bersih]].map(([nm, d]) => { const r = { nm, _kelas: /^Laba/.test(nm) ? 'total' : '' }; bl.forEach((b, i) => r[b] = d[i]); r.tot = d.reduce((a, x) => a + x, 0); return r; });
  isi.append(panel('Tabel laba rugi', '', tabel([{ k: 'nm', j: 'Pos' }, ...bl.map(b => ({ k: b, j: fYM(b), n: 1, f: fRpS })), { k: 'tot', j: 'Total', n: 1, f: fRpS }], rows)));
  // beban terbesar
  const bm = {}; cabDipilih().forEach(c => (S.data.cabang[c].beban || []).forEach(x => { const y = bm[x.nama] ||= { nama: x.nama, b: {} }; for (const [k, v] of Object.entries(x.b)) y.b[k] = (y.b[k] || 0) + v; }));
  const be = Object.values(bm).map(x => ({ ...x, tot: bl.reduce((a, b) => a + (x.b[b] || 0), 0), ini: x.b[bl[n - 1]] || 0, lalu: x.b[bl[n - 2]] || 0 })).filter(x => x.tot).sort((a, b) => b.tot - a.tot);
  if (be.length) isi.append(panel('Rincian beban', 'klik judul kolom untuk mengurutkan', tabel([{ k: 'nama', j: 'Akun beban' }, { k: 'ini', j: fYM(bl[n - 1]), n: 1, f: fRp }, { k: 'lalu', j: fYM(bl[n - 2] || bl[0]), n: 1, f: fRp }, { k: 'tot', j: 'Total ' + S.periode + ' bln', n: 1, f: fRp }], be, { urut: 3, total: 1, cari: 1 })));
}

// Laba rugi versi hitungan app (data faktur): omset - modal barang terjual = laba kotor, per cabang
function vLabaFaktur(isi) {
  const bl = bulanPeriode(), n = bl.length, cabs = cabDipilih();
  const nilai = (c, b, k) => ((S.data.cabang[c].lr || {})[b] || {})[k] || 0;
  const sum = k => bl.map(b => cabs.reduce((a, c) => a + nilai(c, b, k), 0));
  const pd = sum('pendapatan'), hpp = sum('hpp'), tk = sum('taksir'), beli = perBulan(d => d.beli?.h);
  const kotor = pd.map((v, i) => v - hpp[i]), mg = (l, p) => p ? (l / p * 100).toFixed(1).replace('.', ',') + '%' : '-';
  isi.append(el('div', { class: 'baris' },
    stat('Omset ' + fYM(bl[n - 1]), fRpS(pd[n - 1]), ubah(pd[n - 1], pd[n - 2]), '#ec4899'),
    stat('Modal barang terjual', fRpS(hpp[n - 1]), 'HPP bulan ini', '#818cf8'),
    stat('Laba kotor ' + fYM(bl[n - 1]), fRpS(kotor[n - 1]), 'margin ' + mg(kotor[n - 1], pd[n - 1]), '#34d399'),
    stat('Pembelian ' + fYM(bl[n - 1]), fRpS(beli[n - 1]), 'barang masuk', '#38bdf8')));
  const p = panel('Omset, modal & laba kotor per bulan', S.periode + ' bulan');
  grafik(p, bl.map(fYM), [{ label: 'Omset', data: pd, warna: '#f472b6' }, { label: 'Modal', data: hpp, warna: '#818cf8' }, { label: 'Laba kotor', data: kotor, tipe: 'line', warna: '#34d399' }]);
  isi.append(p);
  // per cabang
  const rc = cabs.map(c => {
    const o = bl.reduce((a, b) => a + nilai(c, b, 'pendapatan'), 0), h = bl.reduce((a, b) => a + nilai(c, b, 'hpp'), 0);
    const oi = nilai(c, bl[n - 1], 'pendapatan'), hi = nilai(c, bl[n - 1], 'hpp');
    return { cab: c, oi, hi, li: oi - hi, mi: mg(oi - hi, oi), o, h, l: o - h, m: mg(o - h, o) };
  });
  isi.append(panel('Per cabang', fYM(bl[n - 1]) + ' & total ' + S.periode + ' bulan', tabel([{ k: 'cab', j: 'Cabang' }, { k: 'oi', j: 'Omset ' + fYM(bl[n - 1]), n: 1, f: fRpS }, { k: 'hi', j: 'Modal', n: 1, f: fRpS }, { k: 'li', j: 'Laba kotor', n: 1, f: fRpS }, { k: 'mi', j: 'Margin' },
    { k: 'o', j: 'Omset ' + S.periode + ' bln', n: 1, f: fRpS }, { k: 'l', j: 'Laba kotor ' + S.periode + ' bln', n: 1, f: fRpS }, { k: 'm', j: 'Margin ' + S.periode + ' bln' }], rc)));
  const rows = [['Omset (tanpa jual ke cabang)', pd], ['Modal barang terjual (HPP)', hpp], ['Laba kotor', kotor], ['Pembelian barang', beli]].map(([nm, d]) => { const r = { nm, _kelas: /^Laba/.test(nm) ? 'total' : '' }; bl.forEach((b, i) => r[b] = d[i]); r.tot = d.reduce((a, x) => a + x, 0); return r; });
  const rm = { nm: 'Margin', _kelas: '' }; bl.forEach((b, i) => rm[b] = mg(kotor[i], pd[i])); rm.tot = mg(kotor.reduce((a, x) => a + x, 0), pd.reduce((a, x) => a + x, 0)); rows.splice(3, 0, rm);
  const fx = v => typeof v === 'string' ? v : fRpS(v);
  isi.append(panel('Tabel per bulan', '', tabel([{ k: 'nm', j: 'Pos' }, ...bl.map(b => ({ k: b, j: fYM(b), n: 1, f: fx })), { k: 'tot', j: 'Total', n: 1, f: fx }], rows)));
  const tkTot = tk.reduce((a, x) => a + x, 0), hTot = hpp.reduce((a, x) => a + x, 0);
  isi.append(el('div', { class: 'panel kaca' }, el('h3', {}, 'Cara hitung'), el('p', { class: 'info', html:
    'Dihitung app dari data penjualan & pembelian, bukan laporan Accurate. <b>Omset</b> = total faktur penjualan ke pelanggan (jual ke cabang lain tidak dihitung). ' +
    '<b>Modal</b> = jumlah barang terjual x harga beli rata-rata barang itu dari faktur pembelian 6 bulan (kalau tidak ada, pakai biaya di Daftar Barang). ' +
    (tkTot ? 'Barang yang belum pernah dibeli dalam data (' + mg(tkTot, hTot) + ' dari modal) ditaksir dengan rasio modal barang lain di bulan yang sama. ' : '') +
    '<b>Biaya operasional</b> (gaji, listrik, sewa) tidak ada di data penjualan/pembelian, jadi belum dikurangkan: angka ini laba kotor, bukan laba bersih.' })));
}

/* ================= CEK KECURANGAN ================= */
const JENIS_TEMUAN = {
  mundur: ['merah', 'Input mundur', 'Transaksi baru dibuat dengan tanggal yang sudah lewat (lebih dari toleransi hari, atau ke bulan yang sudah lewat).'],
  ubah: ['kuning', 'Diedit belakangan', 'Transaksi lama diubah nilainya beberapa hari/bulan sesudah tanggal transaksi.'],
  tgl: ['kuning', 'Tanggal dipindah', 'Tanggal transaksi lama diganti.'],
  hapus: ['merah', 'Dihapus', 'Transaksi yang sudah ada kemudian dihapus (bukan di hari yang sama).'],
};
const ASAL = { log: 'Log Accurate', urutan: 'Urutan nomor jurnal', arsip: 'Banding data lama', saldo: 'Saldo kas' };
function vKecurangan(isi) {
  const semua = []; cabDipilih().forEach(c => (S.data.cabang[c].temuan || []).forEach(t => semua.push({ ...t, cab: c })));
  const c0 = S.data.cabang[cabDipilih()[0]] || {};
  if (modeFaktur()) isi.append(el('div', { class: 'panel kaca' }, el('h3', {}, 'Cara kerja cek balik'), el('p', { class: 'info', html:
    'App menyimpan salinan setiap faktur penjualan & pembelian (nomor, tanggal, nilai, pihak), lalu membandingkannya setiap data baru masuk dari SyncTool. Ditandai: <b>faktur penjualan baru yang tanggalnya mundur</b> (lebih dari ' + (c0.toleransi || 3) + ' hari, atau ke bulan yang sudah lewat), <b>nilai/pelanggan faktur berubah</b>, <b>tanggal dipindah</b>, dan <b>faktur hilang</b>. Faktur pembelian yang datang belakangan tidak dianggap mundur. Arsip mulai: ' + cabDipilih().map(c => c + ' ' + fTgl(S.data.cabang[c].arsipMulai)).join(', ') + '.' })));
  else isi.append(el('div', { class: 'panel kaca' }, el('h3', {}, 'Cara kerja cek balik'), el('p', { class: 'info', html:
    '<b>1. Log Accurate</b> — setiap simpan, edit, dan hapus di Accurate tercatat dengan jam, user, dan komputer. Ditandai: transaksi baru yang tanggalnya mundur, transaksi lama yang diedit, tanggal dipindah, dan transaksi yang dihapus. ' +
    '<b>2. Urutan nomor jurnal</b> — nomor jurnal selalu naik saat diinput, jadi nomor besar dengan tanggal jauh lebih tua berarti diinput mundur (untuk masa sebelum log). ' +
    '<b>3. Banding data lama</b> — app menyimpan sidik setiap transaksi dan saldo akhir bulan, lalu membandingkan setiap data baru. ' +
    'Toleransi ' + (c0.toleransi || 3) + ' hari. Log mulai: ' + cabDipilih().map(c => c + ' ' + fTgl(S.data.cabang[c].logMulai)).join(', ') + '. Arsip mulai: ' + cabDipilih().map(c => c + ' ' + fTgl(S.data.cabang[c].arsipMulai)).join(', ') })));
  let hanyaKas = false, f = 'semua', per = 'semua';
  const kartu = el('div', { class: 'baris' }), wadah = el('div'), wadahU = el('div'), wadahG = el('div');
  const saring = () => semua.filter(t => (f === 'semua' || t.jenis === f) && (!hanyaKas || t.level === 'tinggi') && (per === 'semua' || t.terlihat >= tambahHari(tglAkhir(), -per)));
  const gambarT = () => {
    const ds = saring(); kartu.innerHTML = '';
    Object.entries(JENIS_TEMUAN).forEach(([k, v]) => { const n = ds.filter(t => t.jenis === k).length, nt = ds.filter(t => t.jenis === k && t.level === 'tinggi').length;
      kartu.append(stat(v[1], fN(n), (nt ? `<span class="turun">${fN(nt)} penting</span> · ` : '') + v[2], n ? (v[0] === 'merah' ? '#f87171' : '#fbbf24') : '#34d399')); });
    // per user
    const pu = {}; ds.forEach(t => { if (!t.user) return; const k = t.user + (S.cabang === 'Semua' ? ' (' + t.cab + ')' : ''); const u = pu[k] ||= { user: k, mundur: 0, ubah: 0, hapus: 0, kas: 0, nilai: 0 };
      if (t.jenis === 'mundur') u.mundur++; else if (t.jenis === 'hapus') u.hapus++; else u.ubah++; if (t.level === 'tinggi') u.kas++; u.nilai += Math.abs((t.baru ?? t.lama) || 0); });
    wadahU.innerHTML = ''; wadahU.append(tabel([{ k: 'user', j: 'User' }, { k: 'mundur', j: 'Input mundur', n: 1 }, { k: 'ubah', j: 'Edit', n: 1 }, { k: 'hapus', j: 'Hapus', n: 1 }, { k: 'kas', j: 'Penting', n: 1 }, { k: 'nilai', j: 'Nilai', n: 1, f: fRp }], Object.values(pu), { urut: 5, total: 1 }));
    // grafik per minggu
    wadahG.innerHTML = ''; S.charts = S.charts.filter(c => !wadahG.contains(c.canvas));
    const mg = []; for (let i = 11; i >= 0; i--) mg.push(tambahHari(tglAkhir(), -7 * i - 6));
    grafik(wadahG, mg.map(fTglP), Object.entries(JENIS_TEMUAN).filter(([k]) => k !== 'kas_minus').map(([k, v], i) => ({ label: v[1], warna: ['#f87171', '#fbbf24', '#fb923c', '#e879f9'][i],
      data: mg.map(a => ds.filter(t => t.jenis === k && t.terlihat >= a && t.terlihat <= tambahHari(a, 6)).length) })), { qty: 1, tumpuk: S.grafik === 'bar' });
    wadah.innerHTML = ''; wadah.append(tabel([
      { k: 'level', j: '', f: v => v === 'tinggi' ? '<span class="chip merah">Penting</span>' : '<span class="chip biru">Cek</span>' },
      { k: 'jenis', j: 'Jenis', f: v => `<span class="chip ${JENIS_TEMUAN[v]?.[0] || 'biru'}">${JENIS_TEMUAN[v]?.[1] || v}</span>` },
      { k: 'cab', j: 'Cabang' }, { k: 'no', j: 'No. bukti' }, { k: 'sumber', j: 'Transaksi' }, { k: 'tgl', j: 'Tgl transaksi', f: (v, r) => fTgl(v) + (r.tglBaru ? ' → ' + fTgl(r.tglBaru) : '') },
      { k: 'terlihat', j: 'Disimpan / terlihat', f: (v, r) => fTgl(v) + (r.jam ? ' ' + r.jam : '') }, { k: 'telat', j: 'Telat (hari)', n: 1, jumlah: false },
      { k: 'user', j: 'User' }, { k: 'pc', j: 'Komputer' },
      { k: 'lama', j: 'Nilai lama', n: 1, f: v => v == null ? '-' : fRp(v) }, { k: 'baru', j: 'Nilai baru', n: 1, f: v => v == null ? '-' : fRp(v) },
      { k: 'kas', j: 'Kena kas', n: 1, f: v => v ? fRp(v) : '' }, { k: 'ket', j: 'Keterangan' }, { k: 'asal', j: 'Sumber cek', f: v => ASAL[v] || v || '' }],
      ds.map(t => ({ ...t, telat: t.tgl && t.terlihat ? Math.round((new Date(t.terlihat) - new Date(t.tgl)) / 864e5) : null })), { cari: 1, maks: 1500 }));
  };
  const filt = el('div', { class: 'seg' });
  ['semua', ...Object.keys(JENIS_TEMUAN)].forEach(k => filt.append(el('button', { class: k === f ? 'aktif' : '', onclick: e => { f = k; filt.querySelectorAll('button').forEach(b => b.classList.toggle('aktif', b === e.currentTarget)); gambarT(); } }, k === 'semua' ? 'Semua' : JENIS_TEMUAN[k][1])));
  const segP = el('div', { class: 'seg' }); [['semua', 'Semua waktu'], [7, '7 hari'], [30, '30 hari'], [90, '90 hari']].forEach(([v, l]) => segP.append(el('button', { class: v === per ? 'aktif' : '', onclick: e => { per = v; segP.querySelectorAll('button').forEach(b => b.classList.toggle('aktif', b === e.currentTarget)); gambarT(); } }, l)));
  const cb = el('label', { class: 'ingat', style: 'margin:0' }, el('input', { type: 'checkbox', onchange: e => { hanyaKas = e.target.checked; gambarT(); } }), 'Hanya yang penting (kena kas / jurnal / dihapus / bulan lewat)');
  isi.append(el('div', { class: 'panel kaca' }, el('div', { class: 'tgl-pil' }, filt, segP, cb)));
  isi.append(kartu);
  const pG = panel('Temuan per minggu', 'menurut tanggal disimpan', wadahG), pU = panel('Temuan per user', 'siapa yang paling sering', wadahU);
  isi.append(semua.some(t => t.user) ? el('div', { class: 'baris dua' }, pG, pU) : pG);
  const p = panel('Daftar temuan', 'terbaru di atas · klik judul kolom untuk mengurutkan', wadah); if (semua.some(t => t.level === 'tinggi')) p.classList.add('alarm');
  isi.append(p); gambarT();
}

/* ---------- data contoh (?demo) ---------- */
function demo(peran) {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const akhir = '2026-12-10', cab = {};
  const nmPel = ['BENGKEL JAYA ABADI','UD SUMBER MOTOR','CV MAJU JAYA','TOKO BAN SINAR','BENGKEL BUDI','AHASS KARYA','PUTRA MOTOR','BENGKEL RIZKY','ANUGRAH PARTS','SURYA TEKNIK','BENGKEL DOEL','MEGA MOTOR','TUNAI'];
  const nmPem = ['PT INTI PRIMA KENCANA','PT GAJAH KARYA INDONESIA','CV SURYA OLI','PT ASTRA OTOPARTS','PT IRC','DELVINO MOTOR'];
  for (const [ci, c] of ['Andrian', 'Delvino', 'DF'].entries()) {
    const f = [1.3, 1, .8][ci], jh = {}, bh = {}, kh = {}, pulang = [], temuan = [];
    const akun = [{ no: '1101', nama: 'Kas Kasir', jenis: 'kasir' }, { no: '1102', nama: 'Bank BCA', jenis: 'bca' }, { no: '1103', nama: 'Bank BNI', jenis: 'bni' }, { no: '1104', nama: 'Bank BRI', jenis: 'bri' }];
    const sal = { 1101: 5e6, 1102: 80e6 * f, 1103: 40e6 * f, 1104: 25e6 * f };
    for (let i = 400; i >= 0; i--) {
      const t = tambahHari(akhir, -i), dow = new Date(t).getUTCDay(); if (dow === 0) continue;
      const v = (25e6 + r() * 20e6) * f * (1 + .15 * Math.sin(i / 30)), fk = Math.round(40 + r() * 30), tunai = v * (.45 + r() * .2);
      jh[t] = [v, fk, Math.round(fk * 3.2), tunai]; if (r() < .6) bh[t] = [v * (.5 + r() * .6), Math.round(2 + r() * 6), Math.round(50 + r() * 200)];
      const pul = Math.round(tunai * .8 / 1e5) * 1e5; pulang.push({ t, nilai: pul, ket: 'Setor/bawa pulang kasir', no: 'KK-' + t.replace(/-/g, '').slice(2) });
      const m = { 1101: [tunai, pul + 3e5 * r(), 0], 1102: [(v - tunai) * .6, 15e6 * f * r(), 0], 1103: [(v - tunai) * .25 + pul * .5, 10e6 * f * r(), 0], 1104: [(v - tunai) * .15 + pul * .5, 8e6 * f * r(), 0] };
      for (const k in m) m[k] = [m[k][0], 0, 0, m[k][1], 0, 0]; kh[t] = m;
    }
    const bl = daftarBulan(akhir, 14), pel = nmPel.map((n, i) => ({ n, b: Object.fromEntries(bl.map(b => [b, r() < .9 || n === 'TUNAI' ? [(i === 12 ? 300e6 : 60e6 / (i + 1)) * f * (.7 + r() * .6), Math.round(10 + r() * 40), Math.round(30 + r() * 100)] : undefined]).filter(x => x[1])), piutang: i === 12 ? 0 : r() * 30e6 * f, akhir: tambahHari(akhir, -Math.round(r() * 20)) }));
    const pem = nmPem.map((n, i) => ({ n, b: Object.fromEntries(bl.map(b => [b, [80e6 / (i + 1) * f * (.6 + r() * .8), Math.round(2 + r() * 8), 0]])), hutang: r() * 50e6, akhir: tambahHari(akhir, -Math.round(r() * 10)) }));
    const lr = {}; bl.forEach(b => { const pd = Object.entries(jh).filter(([t]) => t.startsWith(b)).reduce((a, [, v]) => a + v[0], 0); lr[b] = { pendapatan: pd, hpp: pd * .72, beban: 35e6 * f * (.9 + r() * .2), lainMasuk: 1e6 * r(), lainKeluar: 2e6 * r() }; });
    const beban = ['Gaji karyawan', 'Listrik & air', 'Sewa toko', 'Transport & bensin', 'Makan karyawan', 'Telepon & internet'].map((nama, i) => ({ nama, b: Object.fromEntries(bl.map(b => [b, [18e6, 3e6, 8e6, 2.5e6, 2e6, .8e6][i] * f * (.85 + r() * .3)])) }));
    temuan.push({ level: 'tinggi', user: 'SUPERVISOR', pc: 'SERVER', jam: '16:20', asal: 'log', jenis: 'mundur', no: 'JV/2026/11/0087', sumber: 'Jurnal umum', tgl: '2026-11-14', terlihat: '2026-12-09', akun: '1101 Kas Kasir', lama: null, baru: -4500000, ket: 'Kas keluar dicatat ke November, baru muncul 9 Des' });
    if (ci !== 1) temuan.push({ level: 'sedang', user: 'KASIR', pc: 'LAPTOP', jam: '12:38', asal: 'log', jenis: 'ubah', no: 'FJ-2611-0451', sumber: 'Faktur penjualan', tgl: '2026-11-28', terlihat: '2026-12-08', akun: '4100 Penjualan', lama: 2350000, baru: 1850000, ket: 'Nilai faktur turun Rp 500.000' });
    if (ci === 2) temuan.push({ level: 'tinggi', user: 'ADMIN', pc: 'KASIR-1', jam: '09:02', asal: 'log', jenis: 'hapus', no: 'FJ-2612-0102', sumber: 'Faktur penjualan', tgl: '2026-12-03', terlihat: '2026-12-10', akun: '4100 Penjualan', lama: 975000, baru: null, ket: 'Faktur tunai hilang' });
    const nb = [{ no: '1101', nama: 'Kas Kasir', tipe: 'aset', saldo: sal[1101] }, { no: '1102', nama: 'Bank BCA', tipe: 'aset', saldo: sal[1102] }, { no: '1103', nama: 'Bank BNI', tipe: 'aset', saldo: sal[1103] }, { no: '1104', nama: 'Bank BRI', tipe: 'aset', saldo: sal[1104] },
      { no: '1201', nama: 'Piutang usaha', tipe: 'aset', saldo: 210e6 * f }, { no: '1301', nama: 'Persediaan barang', tipe: 'aset', saldo: 1.8e9 * f }, { no: '1501', nama: 'Peralatan toko', tipe: 'aset', saldo: 120e6 * f },
      { no: '2101', nama: 'Hutang usaha', tipe: 'kewajiban', saldo: 310e6 * f }, { no: '3100', nama: 'Modal pemilik', tipe: 'modal', saldo: 0 }];
    nb[8].saldo = nb.filter(x => x.tipe === 'aset').reduce((a, x) => a + x.saldo, 0) - nb[7].saldo;
    cab[c] = { sampai: akhir, arsipMulai: '2026-12-11', logMulai: '2026-08-31', toleransi: 3, jual: { h: jh }, beli: { h: bh }, pelanggan: pel, pemasok: pem.filter(p => p.n.slice(0, 4) !== c.toUpperCase().slice(0, 4)), kas: { akun, h: kh }, pulang, lr, beban, temuan,
      neraca: { tgl: akhir, baris: nb }, neracaBanding: [{ bulan: '2026-11', dicatat: '2026-12-01', baris: [{ no: '1101', nama: 'Kas Kasir', tercatat: 6.2e6, sekarang: ci === 1 ? 6.2e6 : 1.7e6 }, { no: '1301', nama: 'Persediaan barang', tercatat: 1.8e9, sekarang: 1.8e9 }] }],
      barang: Array.from({ length: 60 }, (_, i) => ({ k: 'BRG' + (1000 + i), n: ['KAMPAS REM', 'BUSI', 'OLI MESIN 1L', 'BAN DALAM', 'RANTAI', 'AKI KERING'][i % 6] + ' ' + (i + 1), q: Math.round(r() * 400 * f), v: r() * 40e6 * f })) };
    if (peran === 'gudang') { const x = cab[c]; cab[c] = { sampai: x.sampai, jual: { h: Object.fromEntries(Object.entries(jh).map(([t, v]) => [t, [v[0], v[1], v[2], 0]])) }, pelanggan: x.pelanggan.map(p => ({ ...p, piutang: 0 })), barang: x.barang }; }
    if (peran === 'supervisor') { const x = cab[c]; cab[c] = { sampai: x.sampai, jual: x.jual, kas: x.kas, pulang: x.pulang }; }
  }
  return { v: 1, peran, dibuat: new Date().toISOString(), cabang: cab };
}

/* ---------- mulai ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
(() => { const m = JSON.parse(localStorage.getItem('keu_masuk') || 'null'); if (m) { document.querySelectorAll('.btn-peran').forEach(x => x.classList.toggle('aktif', x.dataset.p === m.peran)); masuk(m); } })();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.data && Date.now() - (S.terakhirCek || 0) > 300000) { S.terakhirCek = Date.now(); $('#btnSegar').click(); } });
