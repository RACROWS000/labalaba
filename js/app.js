(function () {
  'use strict';
  const LB = window.LB;
  const { h, rp, ribuan, persen, tanggal, bulat } = LB;
  const $ = (i) => document.getElementById(i);
  const semua = (q) => [...document.querySelectorAll(q)];
  const SIMPAN = 'labalaba-1';
  const PER_HALAMAN = 60;
  const LAYAR = ['ringkasan', 'produk', 'harga', 'biaya', 'laporan'];
  const STATUS = { kosong: 'Isi modal', rugi: 'Rugi', tipis: 'Di bawah target', aman: 'Sesuai target' };
  const namaPenuh = (p) => p.nama + (p.variasi ? ' (' + p.variasi + ')' : '');

  /* ---------- Simpanan: modal dan biaya di localStorage, isi laporan di IndexedDB ---------- */
  const S = { files: [], contoh: false, hasil: null, urutan: [], tampil: PER_HALAMAN, buka: new Set(), hargaBaru: new Map(), modal: {}, atur: {}, tren: 'untung', saring: 'semua', urut: { k: 'omzet', naik: false }, lihatHarga: 'perlu' };
  const muat = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const taruh = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* penuh atau diblokir */ } };
  function ambilSimpanan() {
    const t = muat(SIMPAN) || {};
    S.modal = { ...(t.modal || {}) };
    S.atur = { ...LB.ATUR, ...(t.atur || {}) };
  }
  ambilSimpanan();
  const simpan = () => { if (!S.contoh) taruh(SIMPAN, { modal: S.modal, atur: S.atur }); };

  const gudang = (mode, aksi) => new Promise((ok, gagal) => {
    const b = indexedDB.open(SIMPAN, 1);
    b.onupgradeneeded = () => b.result.createObjectStore('isi');
    b.onerror = () => gagal(b.error);
    b.onsuccess = () => {
      const db = b.result, t = db.transaction('isi', mode), q = aksi(t.objectStore('isi'));
      t.oncomplete = () => { db.close(); ok(q.result); };
      t.onerror = t.onabort = () => { db.close(); gagal(t.error); };
    };
  });
  const simpanFile = async () => { if (!S.contoh) try { await gudang('readwrite', (s) => s.put(S.files, 'files')); } catch { /* tanpa simpanan pun tetap jalan */ } };
  const muatFile = async () => { try { return (await gudang('readonly', (s) => s.get('files'))) || []; } catch { return []; } };

  /* ---------- Pesan ---------- */
  function kabar(daftar) {
    const awal = { salah: 'Gagal: ', awas: 'Perhatian: ' };
    $('kabar').replaceChildren(...daftar.map((d) => {
      const e = h('div', { kelas: 'pesan ' + (d.jenis || 'info') },
        h('p', null, awal[d.jenis] ? h('strong', null, awal[d.jenis]) : null, d.teks),
        h('button', { type: 'button', kelas: 'silang', 'aria-label': 'Tutup pesan', onclick: () => e.remove() }, '\u00d7'));
      if (!d.jenis) setTimeout(() => e.remove(), 7000);
      return e;
    }));
  }

  /* ---------- Memasukkan file ---------- */
  /* File diproses bergiliran. Kalau pengguna pindah ke data contoh di tengah jalan, sisanya dibatalkan. */
  let giliran = 0;
  let antre = Promise.resolve();
  function terima(daftar) {
    if (!daftar.length) return;
    const g = giliran;
    antre = antre.then(() => (g === giliran ? proses(daftar, g) : null)).catch((e) => console.error(e));
  }
  async function proses(daftar, g) {
    const pesan = [];
    if (S.contoh) keluarContoh();
    const baru = !S.files.some((f) => f.jenis === 'pesanan');
    let masuk = 0;
    document.body.classList.add('sibuk');
    for (const f of daftar) {
      try {
        const tanda = f.name + '|' + f.size;
        if (S.files.some((x) => x.tanda === tanda)) { pesan.push({ jenis: 'awas', teks: f.name + ' sudah dimasukkan.' }); continue; }
        const sheets = await LB.bacaFile(f.name, await f.arrayBuffer());
        const kenal = LB.kenali(sheets) || (await tanyaKolom(f.name, sheets));
        if (g !== giliran) return;
        if (!kenal) { pesan.push({ jenis: 'awas', teks: f.name + ' tidak dipakai karena kolomnya belum dicocokkan.' }); continue; }
        const d = LB.ambil(sheets, kenal);
        if (!d.n) { pesan.push({ jenis: 'salah', teks: f.name + ' terbaca, tapi tidak ada pesanan di dalamnya. Periksa rentang tanggalnya.' }); continue; }
        S.files.push({ ...d, nama: f.name, tanda });
        masuk++;
        for (const p of d.peringatan) pesan.push({ jenis: 'awas', teks: f.name + ': ' + p });
      } catch (e) {
        const kenal = e instanceof LB.SalahFile;
        pesan.push({ jenis: 'salah', teks: f.name + '. ' + (kenal ? e.message : 'File ini tidak bisa dibaca. Coba unduh ulang dari marketplace.') });
        if (!kenal) console.error(e);
      }
    }
    if (g !== giliran) return;
    document.body.classList.remove('sibuk');
    const siap = S.files.some((f) => f.jenis === 'pesanan');
    if (masuk && !siap) pesan.push({ teks: 'Laporan penghasilan sudah masuk. Sekarang tambahkan daftar pesanan, karena nama produknya ada di file itu.' });
    else if (masuk) pesan.push({ teks: masuk > 1 ? `${masuk} laporan ditambahkan.` : 'Laporan ditambahkan.' });
    kabar(pesan);
    if (!masuk) return;
    simpanFile();
    mulai();
    if (siap && baru) ke(S.hasil.catatan.modalKosong ? 'produk' : 'ringkasan');
  }

  function keluarContoh() {
    S.contoh = false;
    S.files = [];
    ambilSimpanan();
    isiAtur();
  }
  function mulaiContoh() {
    const c = LB.contoh();
    giliran++;
    document.body.classList.remove('sibuk');
    S.contoh = true;
    S.files = c.files.map((f) => ({ ...LB.ambil(f.sheets, LB.kenali(f.sheets)), nama: f.nama, tanda: f.nama }));
    S.modal = { ...c.modal };
    S.atur = { ...LB.ATUR, ...c.atur };
    isiAtur();
    kabar([]);
    mulai();
    ke('ringkasan');
  }

  /* Menghitung ulang semuanya setelah daftar file berubah. */
  function mulai() {
    Object.assign(S, { tampil: PER_HALAMAN, saring: 'semua', lihatHarga: 'perlu' });
    $('cari').value = '';
    S.buka.clear();
    S.hargaBaru.clear();
    const siap = S.files.some((f) => f.jenis === 'pesanan');
    $('depan').hidden = siap;
    $('papan').hidden = !siap;
    $('pitaContoh').hidden = !S.contoh;
    if (!siap) return;
    hitung();
    aturUlang();
    gambarBerkas();
  }

  /* ---------- Pindah layar ---------- */
  let kini = null;
  function tampilkan(nama, fokus) {
    if ($('papan').hidden) return;
    if (!LAYAR.includes(nama)) nama = 'ringkasan';
    const ganti = kini !== nama;
    kini = nama;
    semua('.layar').forEach((e) => (e.hidden = e.dataset.layar !== nama));
    semua('#menu a').forEach((a) => (a.hash === '#' + nama ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (nama === 'harga') gambarHarga();
    if (ganti) window.scrollTo({ top: 0, behavior: 'instant' });
    if (fokus) document.querySelector(`[data-layar=${nama}] h1`).focus({ preventScroll: true });
  }
  function ke(nama) {
    try { if (location.hash !== '#' + nama) location.hash = nama; } catch { /* dibuka di dalam bingkai */ }
    kini = null;
    tampilkan(nama, true);
  }
  function keDepan() {
    try { history.replaceState(null, '', location.pathname); } catch { /* dibuka di dalam bingkai */ }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  addEventListener('hashchange', () => { if (location.hash.slice(1) !== kini) tampilkan(location.hash.slice(1), true); });
  semua('.samping a').forEach((a) => a.addEventListener('click', (e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); ke(a.hash.slice(1)); } }));

  /* ---------- Hitung, ringkasan ---------- */
  function hitung() {
    S.hasil = LB.hitung(S.files, S.modal, S.atur);
    ringkasan();
  }
  const semuaKosong = () => S.hasil.catatan.modalKosong === S.hasil.produk.length;
  const perluNaik = () => S.hasil.produk.filter((p) => (p.status === 'rugi' || p.status === 'tipis') && p.saran);
  const tambahan = (p, harga) => LB.untungDiHarga(p, harga) * p.barang - p.untung;

  function ringkasan() {
    const { total: T, produk, harian, catatan: C, dari, sampai } = S.hasil;
    const belum = semuaKosong();
    document.body.classList.toggle('pakaiKiraan', C.kiraan > 0);

    $('periode').textContent = dari === null ? 'Laporanmu' : dari === sampai ? tanggal(dari) : tanggal(dari) + ' sampai ' + tanggal(sampai);
    const judul = !produk.length ? 'belum ada pesanan yang bisa dihitung'
      : belum ? 'uang masuk ' + rp(T.cair)
      : (T.untung < 0 ? 'rugi ' : 'untung ') + rp(Math.abs(T.untung)) + (C.modalKosong ? ', sementara' : '');
    const lengkap = (C.kiraan ? 'perkiraan ' : '') + judul;
    $('judulHasil').textContent = lengkap[0].toUpperCase() + lengkap.slice(1);
    $('judulHasil').classList.toggle('minus', !belum && T.untung < 0);

    const rugi = produk.filter((p) => p.status === 'rugi');
    $('jelas').textContent = !produk.length ? 'Semua pesanan di laporan ini batal, belum dibayar, atau uangnya belum cair.'
      : belum ? 'Angka ini belum dikurangi modal barang.'
      : rugi.length ? `${ribuan(rugi.length)} produk merugi, totalnya ${rp(rugi.reduce((s, p) => s - p.untung, 0))}.`
      : C.modalKosong ? 'Angkanya masih terlalu tinggi karena sebagian modal belum diisi.' : 'Tidak ada produk yang merugi di periode ini.';

    const angka = (l, n, k) => h('div', null, h('dt', null, l), h('dd', null, n), h('small', null, k));
    $('angka').replaceChildren(
      angka('Penjualan', rp(T.omzet), `${ribuan(T.barang)} barang, ${ribuan(T.pesanan)} pesanan`),
      angka('Uang masuk', rp(T.cair), T.omzet > 0 ? `${persen(T.cair / T.omzet)} dari penjualan` : ''),
      angka('Margin bersih', belum || !(T.omzet > 0) ? '\u2013' : persen(T.untung / T.omzet), `Targetmu ${persen(S.atur.target / 100)}`),
      angka('Untung per pesanan', belum || !T.pesanan ? '\u2013' : rp(T.untung / T.pesanan), 'Rata-rata'));

    $('mini').replaceChildren(...(belum ? [h('span', null, 'Uang masuk'), h('b', null, rp(T.cair))]
      : [h('span', null, (C.modalKosong ? 'Untung sementara' : (C.kiraan ? 'Perkiraan ' + (T.untung < 0 ? 'rugi' : 'untung') : T.untung < 0 ? 'Rugi' : 'Untung') + (T.omzet > 0 ? `, ${persen(T.untung / T.omzet)}` : ''))), h('b', null, rp(T.untung))]));
    $('nKosong').hidden = !C.modalKosong;
    $('nKosong').replaceChildren(ribuan(C.modalKosong), h('span', { kelas: 'sr' }, ' produk belum ada modalnya'));

    LB.gambarArus($('arus'), S.hasil);
    gambarHarian(harian);
    gambarLangkah();
    gambarSumbang();
    gambarMaju();
    gambarEfek();
    gambarLuar();
  }

  /* Paling banyak dua langkah, dari yang paling memengaruhi ketepatan angka. */
  function gambarLangkah() {
    const C = S.hasil.catatan, x = [];
    if (C.modalKosong) x.push(['Isi modal ' + ribuan(C.modalKosong) + ' produk', 'Untung baru bisa dihitung setelah modalnya ada.', 'Isi modal', () => { S.saring = 'kosong'; aturUlang(); ke('produk'); }]);
    if (C.kiraan) x.push(['Tambahkan laporan penghasilan', `Potongan ${ribuan(C.kiraan)} pesanan masih memakai perkiraan.`, 'Tambah laporan', () => ke('laporan')]);
    const naik = perluNaik();
    if (naik.length) x.push([`Naikkan harga ${ribuan(naik.length)} produk`, `Untungmu bisa bertambah sekitar ${rp(naik.reduce((s, p) => s + tambahan(p, p.saran), 0))} kalau jumlah terjualnya tetap.`, 'Coba harga baru', () => ke('harga')]);
    if (!S.atur.kemasan && !S.atur.iklan) x.push(['Catat biaya kemasan dan iklan', 'Dua biaya ini tidak ada di laporan marketplace.', 'Isi biaya', () => ke('biaya')]);
    $('langkah').replaceChildren(...x.slice(0, 2).map(([j, t, b, aksi]) => h('div', null, h('p', null, h('b', null, j), t), h('button', { type: 'button', kelas: 'tombol pekat', onclick: aksi }, b))));
  }

  function gambarHarian(harian) {
    const belum = semuaKosong();
    const k = belum ? 'omzet' : S.tren;
    semua('[data-tren]').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.tren === k); b.disabled = belum && b.dataset.tren === 'untung'; });
    const d = LB.kelompok(harian);
    const minggu = d.length && d[0].sampai > d[0].ms;
    let teks = '';
    if (d.length > 1) {
      const top = d.reduce((a, b) => (b[k] > a[k] ? b : a));
      const turun = d.filter((x) => x.pesanan && x.untung < 0).length;
      teks = `${k === 'untung' ? 'Untung' : 'Penjualan'} tertinggi ${minggu ? 'di minggu yang dimulai ' : ''}${tanggal(top.ms)}, ${rp(top[k])}.` + (k === 'untung' && turun ? ` ${ribuan(turun)} ${minggu ? 'minggu' : 'hari'} berakhir rugi.` : '');
    }
    $('kataTren').textContent = teks;
    LB.gambarTren($('tren'), harian, k, 250);
  }

  function gambarSumbang() {
    const ada = S.hasil.produk.filter((p) => p.status !== 'kosong').sort((a, b) => b.untung - a.untung);
    if (!ada.length) { $('sumbang').replaceChildren(h('p', { kelas: 'bantu' }, 'Peringkat muncul setelah modalnya diisi.')); return; }
    const x = ada.length <= 10 ? ada : [...ada.slice(0, 5), ...ada.slice(-5)];
    const besar = Math.max(...x.map((p) => Math.abs(p.untung))) || 1;
    $('sumbang').replaceChildren(h('ul', { kelas: 'sumbang' }, x.map((p) => h('li', { kelas: p.untung < 0 ? 'turun' : '' },
      h('span', null, p.nama, p.variasi ? h('small', null, p.variasi) : null), h('b', null, rp(p.untung)),
      h('div', { 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(0.6, (Math.abs(p.untung) / besar) * 100).toFixed(2)}%` }))))),
      ada.length > x.length ? h('p', { kelas: 'bantu' }, `5 teratas dan 5 terbawah dari ${ribuan(ada.length)} produk.`) : '');
  }

  /* ---------- Layar Produk ---------- */
  function gambarMaju() {
    const { produk, total: T, catatan: C } = S.hasil;
    const isi = produk.length - C.modalKosong;
    $('kataProduk').textContent = C.modalKosong ? 'Isi modal per barang, yaitu harga beli atau biaya membuatnya. Tekan Enter untuk pindah ke produk berikutnya.' : 'Semua modal sudah terisi. Ubah kapan saja, untungnya langsung dihitung ulang.';
    $('maju').hidden = !C.modalKosong;
    if (!C.modalKosong) return;
    const porsi = T.omzet > 0 ? produk.reduce((s, p) => s + (p.modalSatuan === null ? 0 : p.omzet), 0) / T.omzet : 0;
    $('maju').replaceChildren(h('p', null, h('b', null, `${ribuan(isi)} dari ${ribuan(produk.length)} produk terisi`), h('span', null, `Mencakup ${persen(porsi)} dari penjualan`)),
      h('div', { 'aria-hidden': 'true' }, h('i', { style: `width:${((isi / produk.length) * 100).toFixed(1)}%` })));
  }

  const KOLOM = [
    ['nama', 'Produk', (p) => namaPenuh(p).toLowerCase()], ['barang', 'Terjual', (p) => p.barang], ['harga', 'Harga jual', (p) => p.harga],
    ['potongan', 'Potongan', (p) => (p.omzet > 0 ? p.potongan / p.omzet : null)], ['modal', 'Modal per barang', (p) => p.modalSatuan],
    ['satuan', 'Untung per barang', (p) => (p.status === 'kosong' || !p.barang ? null : p.untungSatuan)], ['margin', 'Margin', (p) => (p.status === 'kosong' ? null : p.margin)],
    ['untung', 'Total untung', (p) => (p.status === 'kosong' ? null : p.untung)],
  ];
  const URUT_HP = [['omzet', false, 'Penjualan terbesar'], ['barang', false, 'Terjual terbanyak'], ['untung', false, 'Paling untung'], ['untung', true, 'Paling rugi'], ['nama', true, 'Nama A sampai Z']];
  $('urut').replaceChildren(...URUT_HP.map(([k, n, l]) => h('option', { value: k + (n ? '+' : '-') }, l)));

  function gambarKepala() {
    const fokus = document.activeElement?.dataset?.urut;
    $('kepalaTabel').replaceChildren(...KOLOM.map(([k, l]) => h('th', { scope: 'col', 'aria-sort': S.urut.k === k ? (S.urut.naik ? 'ascending' : 'descending') : null },
      h('button', { type: 'button', 'data-urut': k, onclick: () => { S.urut = { k, naik: S.urut.k === k ? !S.urut.naik : k === 'nama' }; aturUlang(); } }, l))),
      h('th', { scope: 'col' }, h('span', { kelas: 'sr' }, 'Rincian')));
    if (fokus) $('kepalaTabel').querySelector(`[data-urut=${fokus}]`)?.focus();
    $('urut').value = S.urut.k + (S.urut.naik ? '+' : '-');
  }
  function gambarSaring() {
    const n = { semua: S.hasil.produk.length, kosong: 0, rugi: 0, tipis: 0, aman: 0 };
    for (const p of S.hasil.produk) n[p.status]++;
    const tampil = [['semua', 'Semua'], ['kosong', 'Belum ada modal'], ['rugi', 'Rugi'], ['tipis', 'Di bawah target'], ['aman', 'Sesuai target']].filter(([k]) => k === 'semua' || n[k] || k === S.saring);
    const fokus = $('saring').contains(document.activeElement);
    $('saring').replaceChildren(...tampil.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(S.saring === k), onclick: () => { S.saring = k; aturUlang(); } }, l + ' ', h('span', null, ribuan(n[k])))));
    if (fokus) $('saring').querySelector('[aria-pressed=true]')?.focus();
  }
  function urutkan() {
    const q = $('cari').value.trim().toLowerCase();
    const nilai = KOLOM.find(([k]) => k === S.urut.k)?.[2] || ((p) => p.omzet);
    const arah = S.urut.naik ? 1 : -1;
    S.urutan = S.hasil.produk.filter((p) => (S.saring === 'semua' || p.status === S.saring) && (!q || (p.nama + ' ' + p.variasi + ' ' + p.sku).toLowerCase().includes(q)))
      .sort((a, b) => {
        const x = nilai(a), y = nilai(b);
        if (x === null || y === null) return (x === null) - (y === null) || b.omzet - a.omzet;
        return (x < y ? -1 : x > y ? 1 : 0) * arah || b.omzet - a.omzet;
      }).map((p) => p.k);
  }
  const aturUlang = () => { S.tampil = PER_HALAMAN; urutkan(); gambarTabel(); };
  const perKunci = () => new Map(S.hasil.produk.map((p) => [p.k, p]));

  const barisHidup = new Map();
  function gambarTabel() {
    gambarKepala();
    gambarSaring();
    barisHidup.clear();
    const peta = perKunci();
    $('baris').replaceChildren(...S.urutan.slice(0, S.tampil).flatMap((k, n) => buatBaris(peta.get(k), n)));
    $('nihil').hidden = S.urutan.length > 0;
    $('tabel').hidden = !S.urutan.length;
    const sisa = S.urutan.length - S.tampil;
    $('lagi').hidden = sisa <= 0;
    $('lagi').textContent = `Tampilkan ${ribuan(Math.min(sisa, PER_HALAMAN))} produk lagi`;
    segarkan();
  }
  const berubah = () => { simpan(); hitung(); gambarSaring(); segarkan(); };

  function buatBaris(p, n) {
    const sel = (label, kelas) => h('td', { 'data-l': label, kelas });
    const r = { chip: h('span'), jual: sel('Terjual'), harga: sel('Harga jual'), pot: sel('Potongan'), satuan: sel('Untung per barang', 'kuat'), margin: sel('Margin'), total: sel('Total untung') };
    r.isian = h('input', { id: 'm' + n, inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Modal per barang untuk ' + namaPenuh(p), 'aria-describedby': 's' + n, value: p.modalSatuan === null ? null : ribuan(p.modalSatuan), placeholder: 'Isi modal' });
    r.salah = h('small', { kelas: 'salah', id: 's' + n });
    r.samakan = h('button', { type: 'button', kelas: 'taut kecilkan', hidden: true });
    r.isian.addEventListener('input', () => ubahModal(p.k, r));
    r.isian.addEventListener('change', () => { const v = S.modal[p.k]; if (typeof v === 'number') r.isian.value = ribuan(v); });
    r.isian.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const x = [...barisHidup.values()].map((b) => b.isian);
      x[x.indexOf(r.isian) + 1]?.focus();
    });
    r.samakan.addEventListener('click', () => {
      for (const q of S.hasil.produk) if (q.nama === p.nama && q.modalSatuan === null) {
        S.modal[q.k] = S.modal[p.k];
        const b = barisHidup.get(q.k);
        if (b) b.isian.value = ribuan(S.modal[p.k]);
      }
      r.isian.focus();
      berubah();
    });
    r.tombol = h('button', { type: 'button', kelas: 'taut', 'aria-controls': 'd' + n });
    r.tombol.addEventListener('click', () => { if (!S.buka.delete(p.k)) S.buka.add(p.k); segarkan(); });
    r.dalam = h('td', { colspan: 9 });
    r.detail = h('tr', { kelas: 'detail', id: 'd' + n, hidden: true }, r.dalam);
    r.baris = h('tr', null,
      h('th', { scope: 'row' }, h('span', { kelas: 'nama' }, p.nama), h('span', { kelas: 'var' }, [p.variasi, p.sku].filter(Boolean).join(', ')), r.chip),
      r.jual, r.harga, r.pot,
      h('td', { 'data-l': 'Modal per barang', kelas: 'sModal' }, h('span', { kelas: 'isian' }, h('i', null, 'Rp'), r.isian), r.salah, r.samakan),
      r.satuan, r.margin, r.total, h('td', { kelas: 'sRinci' }, r.tombol));
    barisHidup.set(p.k, r);
    return [r.baris, r.detail];
  }

  function ubahModal(k, r) {
    const t = r.isian.value.trim();
    const n = LB.angka(t);
    const salah = t !== '' && !(n >= 0);
    r.isian.setAttribute('aria-invalid', salah);
    r.salah.textContent = salah ? 'Tulis angka, misalnya 45000' : '';
    if (t === '' || salah) delete S.modal[k]; else S.modal[k] = n;
    berubah();
  }

  /* Memperbarui angka tanpa membuat ulang baris, supaya kursor di kolom isian tidak lompat. */
  function segarkan() {
    const peta = perKunci();
    const kosong = new Map();
    for (const p of peta.values()) if (p.modalSatuan === null) kosong.set(p.nama, (kosong.get(p.nama) || 0) + 1);
    for (const [k, r] of barisHidup) {
      const p = peta.get(k);
      const ada = p.status !== 'kosong';
      r.baris.className = 'st-' + p.status;
      r.chip.textContent = STATUS[p.status];
      r.chip.className = 'chip ' + p.status;
      r.jual.replaceChildren(ribuan(p.barang), p.retur ? h('small', null, ' ' + ribuan(p.retur) + '\u00a0retur') : '');
      r.harga.textContent = p.barang ? rp(p.harga) : '\u2013';
      r.pot.textContent = p.omzet > 0 ? persen(p.potongan / p.omzet) : rp(p.potongan);
      r.satuan.textContent = ada && p.barang ? rp(p.untungSatuan) : '\u2013';
      r.margin.textContent = ada && p.margin !== null ? persen(p.margin) : '\u2013';
      r.total.textContent = ada ? rp(p.untung) : '\u2013';
      const lain = ada ? kosong.get(p.nama) || 0 : 0;
      r.samakan.hidden = !lain;
      if (lain) r.samakan.textContent = `Pakai juga untuk ${ribuan(lain)} variasi lain`;
      const buka = S.buka.has(k);
      r.tombol.setAttribute('aria-expanded', buka);
      r.tombol.textContent = buka ? 'Tutup' : 'Rincian';
      r.tombol.setAttribute('aria-label', (buka ? 'Tutup rincian ' : 'Rincian ') + namaPenuh(p));
      r.detail.hidden = !buka;
      if (buka) isiDetail(r, p); else r.dalam.replaceChildren();
    }
  }

  function rincianSatuan(p) {
    const per = (n) => n / p.barang;
    const baris = [['Harga jual', p.harga], ['Potongan marketplace', -per(p.potongan)], ['Modal', -per(p.modal)], ['Kemasan', -per(p.kemasan)], ['Iklan', -per(p.iklan)]]
      .filter((b, i) => i === 0 || Math.abs(b[1]) >= 0.5);
    return h('dl', null, baris.map(([l, n]) => h('div', null, h('dt', null, l), h('dd', null, rp(n)))),
      p.status === 'kosong' ? null : h('div', { kelas: 'akhir' + (p.untung < 0 ? ' minus' : '') }, h('dt', null, p.untung < 0 ? 'Rugi per barang' : 'Untung per barang'),
        h('dd', null, rp(p.untungSatuan) + (p.margin !== null ? ` (${persen(p.margin)})` : ''))));
  }
  function isiDetail(r, p) {
    if (!p.barang) { r.dalam.replaceChildren(h('p', null, 'Semua barang ini diretur atau dibatalkan, jadi tidak ada untung per barang.')); return; }
    const target = persen(S.atur.target / 100);
    const kata = p.status === 'kosong' ? 'Isi modalnya dulu untuk melihat saran harga.'
      : p.status === 'aman' ? `Produk ini sudah mencapai target ${target}.`
      : p.saran ? `Supaya untung ${target}, harganya perlu sekitar ${rp(p.saran)}.`
      : `Target ${target} tidak bisa dicapai hanya dengan menaikkan harga, karena potongan dan iklannya terlalu besar.`;
    r.dalam.replaceChildren(h('div', { kelas: 'duaKolom' }, rincianSatuan(p), h('div', null, h('p', null, kata),
      p.status === 'kosong' ? null : h('button', { type: 'button', kelas: 'taut', onclick: () => { S.lihatHarga = p.status === 'aman' || !p.saran ? 'semua' : 'perlu'; ke('harga'); } }, 'Coba harga lain'))));
  }

  /* ---------- Layar Harga ---------- */
  const hargaAwal = (p) => (p.status !== 'aman' && p.saran ? p.saran : bulat(p.harga));
  const hargaPakai = (p) => S.hargaBaru.get(p.k) ?? hargaAwal(p);
  function daftarHarga() {
    const x = S.lihatHarga === 'perlu' ? perluNaik() : S.hasil.produk.filter((p) => p.status !== 'kosong' && p.barang);
    return x.sort((a, b) => tambahan(b, hargaAwal(b)) - tambahan(a, hargaAwal(a)) || b.omzet - a.omzet);
  }
  let hidupHarga = [];
  function gambarHarga() {
    semua('[data-harga]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.harga === S.lihatHarga));
    $('kataHarga').textContent = `Kolom harga baru sudah diisi dengan saran supaya untung ${persen(S.atur.target / 100)}. Ubah sesukamu dan lihat dampaknya.`;
    const x = daftarHarga();
    hidupHarga = [];
    if (!x.length) {
      $('tabelHarga').replaceChildren(h('p', null, semuaKosong() ? 'Saran harga muncul setelah modalnya diisi. ' : S.lihatHarga === 'perlu' ? 'Tidak ada produk yang perlu dinaikkan harganya.' : 'Belum ada produk yang bisa dihitung.',
        semuaKosong() ? h('button', { type: 'button', kelas: 'taut', onclick: () => ke('produk') }, 'Isi modal') : null));
      hitungDampak();
      return;
    }
    const tb = h('tbody');
    for (const p of x.slice(0, 200)) {
      const r = { p, isian: h('input', { inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Harga baru untuk ' + namaPenuh(p), value: ribuan(hargaPakai(p)) }), salah: h('small', { kelas: 'salah' }), satuan: h('td', { 'data-l': 'Untung per barang' }), tambah: h('td', { 'data-l': 'Tambahan untung', kelas: 'kuat' }) };
      r.isian.addEventListener('input', () => { const n = LB.angka(r.isian.value); r.rusak = !(n > 0); if (!r.rusak) S.hargaBaru.set(p.k, n); segarkanHarga(r); hitungDampak(); });
      r.isian.addEventListener('change', () => { if (!r.rusak) r.isian.value = ribuan(hargaPakai(p)); });
      r.baris = h('tr', null, h('th', { scope: 'row' }, h('span', { kelas: 'nama' }, p.nama), h('span', { kelas: 'var' }, [p.variasi, p.sku].filter(Boolean).join(', ')), h('span', { kelas: 'chip ' + p.status }, STATUS[p.status])),
        h('td', { 'data-l': 'Harga sekarang' }, rp(p.harga)),
        h('td', { 'data-l': 'Harga baru', kelas: 'sModal' }, h('span', { kelas: 'isian' }, h('i', null, 'Rp'), r.isian), r.salah), r.satuan, r.tambah);
      hidupHarga.push(r);
      tb.append(r.baris);
      segarkanHarga(r);
    }
    $('tabelHarga').replaceChildren(h('table', { kelas: 'tHarga' }, h('thead', null, h('tr', null, ['Produk', 'Harga sekarang', 'Harga baru', 'Untung per barang', 'Tambahan untung'].map((t) => h('th', { scope: 'col' }, t)))), tb));
    hitungDampak();
  }
  function segarkanHarga(r) {
    const { p } = r;
    r.isian.setAttribute('aria-invalid', !!r.rusak);
    r.salah.textContent = r.rusak ? 'Tulis harga, misalnya 59000' : '';
    if (r.rusak) { r.satuan.replaceChildren('\u2013'); r.tambah.replaceChildren('\u2013'); return; }
    const harga = hargaPakai(p), u = LB.untungDiHarga(p, harga), t = tambahan(p, harga);
    /* Penjualan boleh turun sampai titik di mana total untungnya sama seperti sekarang. */
    const turun = u > 0 && t > 0.5 ? Math.max(0, 1 - Math.max(0, p.untungSatuan) / u) : 0;
    r.satuan.replaceChildren(h('b', { kelas: u < 0 ? 'minus' : '' }, rp(u)), h('small', null, 'sekarang ' + rp(p.untungSatuan)));
    r.tambah.replaceChildren(h('span', { kelas: t > 0.5 ? 'plus' : t < -0.5 ? 'minus' : '' }, (t > 0.5 ? '+' : '') + rp(t)),
      turun > 0.01 && p.untung > 0 ? h('small', null, `Impas kalau penjualan turun ${Math.floor(turun * 100)}%`) : '');
  }
  function hitungDampak() {
    const T = S.hasil.total;
    if (semuaKosong() || !hidupHarga.length) { $('dampak').hidden = true; return; }
    $('dampak').hidden = false;
    const t = hidupHarga.reduce((s, r) => s + (r.rusak ? 0 : tambahan(r.p, hargaPakai(r.p))), 0);
    const satu = (l, n, k) => h('div', { kelas: k }, h('span', null, l), h('b', null, n));
    $('dampak').replaceChildren(satu('Untung sekarang', rp(T.untung)), satu('Dengan harga baru', rp(T.untung + t)), satu('Selisih', (t > 0.5 ? '+' : '') + rp(t), 'inti'),
      h('p', null, 'Dihitung untuk jumlah terjual dan persentase potongan yang sama seperti di laporanmu.'));
  }

  /* ---------- Layar Biaya ---------- */
  const ISIAN = ['kemasan', 'iklan', 'target', 'kiraPersen', 'kiraTetap'];
  function isiAtur() {
    for (const k of ISIAN) { $(k).value = S.atur[k].toLocaleString('id-ID'); $(k).removeAttribute('aria-invalid'); }
    $('returBaik').checked = S.atur.returBaik;
  }
  function gambarEfek() {
    const { total: T, produk } = S.hasil;
    const porsi = (n) => (T.omzet > 0 && n ? `Totalnya ${rp(n)}, atau ${persen(n / T.omzet)} dari penjualan.` : 'Belum diisi.');
    $('eKemasan').textContent = porsi(T.kemasan);
    $('eIklan').textContent = porsi(T.iklan);
    const isi = produk.filter((p) => p.status !== 'kosong');
    $('eTarget').textContent = isi.length ? `${ribuan(isi.filter((p) => p.status === 'aman').length)} dari ${ribuan(isi.length)} produk mencapai target ini.` : '';
  }
  for (const k of ISIAN) {
    const persenan = k === 'target' || k === 'kiraPersen';
    $(k).addEventListener('input', () => {
      const t = $(k).value.trim();
      const n = t === '' ? 0 : persenan ? Number(t.replace(',', '.').replace('%', '')) : LB.angka(t);
      const salah = !(n >= 0) || (persenan && n > 90);
      $(k).setAttribute('aria-invalid', salah);
      if (salah) return;
      S.atur[k] = n;
      berubah();
    });
    $(k).addEventListener('change', () => { $(k).value = S.atur[k].toLocaleString('id-ID'); $(k).removeAttribute('aria-invalid'); });
  }
  $('returBaik').addEventListener('change', (e) => { S.atur.returBaik = e.target.checked; berubah(); });
  $('atur').addEventListener('submit', (e) => e.preventDefault());

  /* ---------- Layar Laporan ---------- */
  function gambarBerkas() {
    $('berkas').replaceChildren(h('ul', { kelas: 'berkasDaftar' }, S.files.map((f) => h('li', null,
      h('span', null, h('b', null, f.jenis === 'pesanan' ? 'Daftar pesanan' : 'Laporan penghasilan'), h('small', null, [f.nama, ribuan(f.n) + ' pesanan', S.contoh ? null : f.asal].filter(Boolean).join(', '))),
      S.contoh ? null : h('button', { type: 'button', kelas: 'tombol kecil', 'aria-label': 'Lepas ' + f.nama, onclick: () => lepasFile(f) }, 'Lepas')))));
  }
  function lepasFile(f) {
    S.files = S.files.filter((x) => x !== f);
    simpanFile();
    mulai();
    if ($('papan').hidden) { keDepan(); }
    kabar([{ teks: f.nama + ' dilepas. Modal yang sudah kamu isi tetap tersimpan.' }]);
  }
  function gambarLuar() {
    const C = S.hasil.catatan, x = [];
    if (C.menunggu) x.push(`${ribuan(C.menunggu)} pesanan belum dihitung karena uangnya belum cair.`);
    if (C.batal) x.push(`${ribuan(C.batal)} pesanan batal dilewati.`);
    if (C.kiraan) x.push(`${ribuan(C.kiraan)} pesanan memakai perkiraan potongan. Tambahkan laporan penghasilan supaya pasti.`);
    if (C.tanpaPesanan) x.push(`${ribuan(C.tanpaPesanan)} baris penghasilan senilai ${rp(C.tanpaPesananRp)} tidak ada di daftar pesanan, jadi tidak dihitung. Samakan rentang tanggal kedua file.`);
    $('luar').hidden = !x.length;
    $('luar').replaceChildren(h('h2', null, 'Yang tidak ikut dihitung penuh'), h('ul', { kelas: 'luar' }, x.map((t) => h('li', null, t))));
  }
  (function caraLagi() { const t = $('tabelCara').cloneNode(true); t.removeAttribute('id'); $('caraLagi').append(t); })();

  /* ---------- Dialog ---------- */
  function tanyaKolom(nama, sheets) {
    const t = LB.tebakKepala(sheets);
    const judul = (sheets[t.sheet]?.baris[t.kepala] || []).map((c) => String(c));
    if (judul.filter(Boolean).length < 2) return Promise.reject(new LB.SalahFile('Tidak ada tabel di file ini.'));
    return new Promise((selesai) => {
      const d = $('dlgKolom');
      let jenis = 'pesanan', hasil = null;
      $('pKolom').textContent = `Kolom di ${nama} belum dikenal. Pilih kolom yang sesuai.`;
      const gambar = () => {
        $('sKolom').textContent = '';
        const kol = Object.entries(LB.KOLOM[jenis]).filter(([, v]) => v.label);
        $('isiKolom').replaceChildren(
          h('label', null, 'Isi file ini', h('select', { id: 'jenisFile', onchange: (e) => { jenis = e.target.value; gambar(); $('jenisFile').focus(); } },
            h('option', { value: 'pesanan', selected: jenis === 'pesanan' }, 'Daftar pesanan'), h('option', { value: 'penghasilan', selected: jenis === 'penghasilan' }, 'Laporan penghasilan'))),
          ...kol.map(([k, v]) => h('label', null, v.label + (v.wajib ? '' : ' (kalau ada)'), h('select', { 'data-k': k },
            h('option', { value: '' }, 'Pilih kolom'), judul.map((j, i) => (j ? h('option', { value: i }, j.slice(0, 60)) : null))))));
      };
      gambar();
      $('okKolom').onclick = () => {
        const peta = {};
        d.querySelectorAll('select[data-k]').forEach((s) => { if (s.value !== '') peta[s.dataset.k] = Number(s.value); });
        const kurang = Object.entries(LB.KOLOM[jenis]).filter(([k, v]) => v.wajib && !(k in peta)).map(([, v]) => v.label.toLowerCase());
        if (kurang.length) { $('sKolom').textContent = 'Masih kurang: ' + kurang.join(', ') + '.'; return; }
        hasil = { jenis, sheet: t.sheet, kepala: t.kepala, peta };
        d.close();
      };
      d.addEventListener('close', () => selesai(hasil), { once: true });
      d.showModal();
    });
  }

  $('tempel').addEventListener('click', () => { $('sTempel').textContent = ''; $('dlgTempel').showModal(); });
  $('okTempel').addEventListener('click', () => {
    const cari = new Map();
    const tambah = (kata, k) => { const x = kata.trim().toLowerCase(); if (x) cari.set(x, (cari.get(x) || new Set()).add(k)); };
    for (const p of S.hasil.produk) { tambah(p.sku, p.k); tambah(p.nama, p.k); tambah(namaPenuh(p), p.k); }
    let isi = 0;
    const gagal = [];
    for (const b of $('teksTempel').value.split(/\r?\n/)) {
      if (!b.trim()) continue;
      const m = /^(.+?)[\s;,]+((?:rp\.?\s*)?\d[\d.,]*(?:\s*(?:rb|ribu|k))?)$/i.exec(b.trim());
      const cocok = m && cari.get(m[1].trim().toLowerCase());
      const n = m ? LB.angka(m[2]) : NaN;
      if (!cocok || !(n >= 0)) { gagal.push(b.trim().slice(0, 40)); continue; }
      for (const k of cocok) { S.modal[k] = n; isi++; }
    }
    if (!isi) { $('sTempel').textContent = gagal.length ? 'Belum ada yang cocok. Pastikan SKU atau namanya sama dengan di tabel.' : 'Tempel daftarnya dulu.'; return; }
    simpan();
    hitung();
    aturUlang();
    $('dlgTempel').close();
    $('teksTempel').value = '';
    kabar([{ jenis: gagal.length ? 'awas' : undefined, teks: `Modal ${ribuan(isi)} produk terisi.` + (gagal.length ? ` ${ribuan(gagal.length)} baris tidak cocok, misalnya "${gagal[0]}".` : '') }]);
  });

  async function salin(t, baris) {
    const asli = t.textContent;
    const aman = (s) => (typeof s === 'string' ? (/^[=+\-@]/.test(s) ? "'" + s : s).replace(/[\t\r\n]+/g, ' ') : s);
    try { await navigator.clipboard.writeText(baris.map((r) => r.map(aman).join('\t')).join('\n')); kabar([{ teks: 'Tersalin. Tempel di Excel atau Google Sheets.' }]); }
    catch { kabar([{ jenis: 'salah', teks: 'browser menolak menyalin. Coba klik sekali lagi.' }]); }
    t.textContent = asli;
  }
  $('salin').addEventListener('click', (e) => salin(e.currentTarget, [['Produk', 'Variasi', 'SKU', 'Terjual', 'Penjualan', 'Potongan', 'Modal', 'Kemasan', 'Iklan', 'Untung', 'Status'],
    ...S.hasil.produk.map((p) => [p.nama, p.variasi, p.sku, p.barang, ...[p.omzet, p.potongan, p.modal, p.kemasan, p.iklan].map(bulat), p.status === 'kosong' ? '' : bulat(p.untung), STATUS[p.status]])]));
  $('salinHarga').addEventListener('click', (e) => salin(e.currentTarget, [['Produk', 'Variasi', 'SKU', 'Harga sekarang', 'Harga baru'],
    ...hidupHarga.filter((r) => !r.rusak).map(({ p }) => [p.nama, p.variasi, p.sku, bulat(p.harga), bulat(hargaPakai(p))])]));
  $('kembali').addEventListener('click', () => { S.hargaBaru.clear(); gambarHarga(); });

  $('hapus').addEventListener('click', () => $('dlgHapus').showModal());
  $('okHapus').addEventListener('click', async () => {
    try { localStorage.removeItem(SIMPAN); await gudang('readwrite', (s) => s.clear()); } catch { /* tidak apa-apa */ }
    $('dlgHapus').close();
    keluarContoh();
    mulai();
    keDepan();
    kabar([{ teks: 'Semua data sudah dihapus dari browser ini.' }]);
  });

  /* ---------- Pasang ---------- */
  semua('[data-buka]').forEach((b) => b.addEventListener('click', () => { $('pilih').value = ''; $('pilih').click(); }));
  semua('[data-coba]').forEach((b) => b.addEventListener('click', mulaiContoh));
  semua('[data-tren]').forEach((b) => b.addEventListener('click', () => { S.tren = b.dataset.tren; gambarHarian(S.hasil.harian); }));
  semua('[data-harga]').forEach((b) => b.addEventListener('click', () => { S.lihatHarga = b.dataset.harga; gambarHarga(); }));
  $('pilih').addEventListener('change', (e) => terima([...e.target.files]));
  $('tutupContoh').addEventListener('click', async () => {
    keluarContoh();
    S.files = await muatFile();
    mulai();
    if ($('papan').hidden) { keDepan(); } else ke('ringkasan');
  });
  $('cari').addEventListener('input', aturUlang);
  $('urut').addEventListener('change', (e) => { S.urut = { k: e.target.value.slice(0, -1), naik: e.target.value.endsWith('+') }; aturUlang(); });
  $('lagi').addEventListener('click', () => { S.tampil += PER_HALAMAN; gambarTabel(); });

  let dalam = 0;
  const bawaFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const lepas = () => { dalam = 0; document.body.classList.remove('seretan'); };
  addEventListener('dragenter', (e) => { if (bawaFile(e) && ++dalam === 1) document.body.classList.add('seretan'); });
  addEventListener('dragleave', (e) => { if (bawaFile(e) && --dalam <= 0) lepas(); });
  addEventListener('dragover', (e) => { if (bawaFile(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { if (!bawaFile(e)) return; e.preventDefault(); lepas(); terima([...e.dataTransfer.files]); });

  /* Halaman depan memakai mesin yang sama dengan data toko contoh. */
  (function depan() {
    const c = LB.contoh();
    const x = LB.hitung(c.files.map((f) => LB.ambil(f.sheets, LB.kenali(f.sheets))), c.modal, c.atur);
    $('cUntung').textContent = 'Untung ' + rp(x.total.untung);
    $('cJelas').textContent = `Dari penjualan ${rp(x.total.omzet)}, ${ribuan(x.total.pesanan)} pesanan.`;
    LB.gambarArus($('cArus'), x);
    LB.gambarTren($('cTren'), x.harian, 'untung', 170);
    const laris = x.produk.reduce((a, b) => (b.barang > a.barang ? b : a));
    const juara = x.produk.reduce((a, b) => (b.untung > a.untung ? b : a));
    $('pAnatomi').textContent = `Di toko contoh, ${laris.nama} terjual ${ribuan(laris.barang)} buah, terbanyak dari semua produk. Setelah semua biaya dikurangi, tiap penjualannya ${laris.untung < 0 ? 'malah rugi' : 'hanya untung'} ${rp(Math.abs(laris.untungSatuan))}.`;
    $('nota').replaceChildren(...[[laris, 'Paling laris'], [juara, 'Paling menguntungkan']].map(([p, l]) =>
      h('article', null, h('p', { kelas: 'bantu' }, `${l}, ${ribuan(p.barang)} terjual`), h('h3', null, namaPenuh(p)), rincianSatuan(p),
        h('p', { kelas: 'totalNota' }, h('span', null, 'Sebulan'), h('b', { kelas: p.untung < 0 ? 'minus' : '' }, rp(p.untung))))));

  })();

  isiAtur();
  muatFile().then((f) => {
    if (!f.length || S.files.length) return;
    S.files = f;
    mulai();
    tampilkan(location.hash.slice(1));
  });
})();
