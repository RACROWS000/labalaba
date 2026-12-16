/* Membaca file laporan (.xlsx dan .csv) langsung di browser, tanpa library luar.
   Hasilnya: [{ nama: 'Nama sheet', baris: [[sel, sel, ...], ...] }]
   Sel berisi teks atau angka. Nomor pesanan yang panjang dibiarkan sebagai teks
   supaya digitnya tidak berubah. */
(function (g) {
  'use strict';
  const LB = (g.LB = g.LB || {});
  const BATAS_FILE = 40 * 1024 * 1024;
  const BATAS_ISI = 400 * 1024 * 1024;

  class SalahFile extends Error {}
  LB.SalahFile = SalahFile;

  const teks = (u8) => new TextDecoder('utf-8').decode(u8);

  async function kembangkan(u8) {
    if (typeof DecompressionStream === 'undefined')
      throw new SalahFile('Browser ini terlalu lama untuk membaca file Excel. Perbarui browsermu, atau simpan laporannya sebagai CSV.');
    const alur = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(alur).arrayBuffer());
  }

  /* .xlsx adalah arsip ZIP. Daftar isinya ada di bagian akhir file. */
  function bukaZip(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let akhir = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (v.getUint32(i, true) === 0x06054b50) { akhir = i; break; }
    }
    if (akhir < 0) throw new SalahFile('File Excel ini rusak atau belum selesai diunduh. Coba unduh ulang laporannya.');
    const jumlah = v.getUint16(akhir + 10, true);
    let p = v.getUint32(akhir + 16, true);
    let total = 0;
    const isi = new Map();
    for (let n = 0; n < jumlah; n++) {
      if (p + 46 > u8.length || v.getUint32(p, true) !== 0x02014b50) break;
      const cara = v.getUint16(p + 10, true);
      const kecil = v.getUint32(p + 20, true);
      total += v.getUint32(p + 24, true);
      const pn = v.getUint16(p + 28, true);
      const pe = v.getUint16(p + 30, true);
      const pk = v.getUint16(p + 32, true);
      const letak = v.getUint32(p + 42, true);
      const nama = teks(u8.subarray(p + 46, p + 46 + pn)).replace(/\\/g, '/');
      isi.set(nama, async () => {
        const awal = letak + 30 + v.getUint16(letak + 26, true) + v.getUint16(letak + 28, true);
        const potong = u8.subarray(awal, awal + kecil);
        if (cara === 0) return potong;
        if (cara === 8) return kembangkan(potong);
        throw new SalahFile('File Excel ini memakai kompresi yang tidak dikenal. Simpan ulang sebagai .xlsx.');
      });
      p += 46 + pn + pe + pk;
    }
    if (total > BATAS_ISI) throw new SalahFile('Isi file ini terlalu besar. Unduh laporan untuk rentang tanggal yang lebih pendek.');
    return isi;
  }

  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const lepas = (s) =>
    s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, k) => {
      if (k[0] !== '#') return ENT[k] ?? m;
      const n = k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    });
  const atr = (s, k) => {
    const m = new RegExp('(?:^|\\s)' + k + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(s);
    return m ? lepas(m[1] ?? m[2]) : null;
  };
  const semuaT = (s) => {
    let h = '';
    s = s.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '');
    for (const m of s.matchAll(/<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g)) h += m[1] || '';
    return lepas(h);
  };
  const kolomKe = (ref) => {
    let n = 0;
    for (let i = 0; i < ref.length; i++) {
      const c = ref.charCodeAt(i);
      if (c < 65 || c > 90) break;
      n = n * 26 + c - 64;
    }
    return n - 1;
  };

  function bacaSheet(xml, bersama) {
    const baris = [];
    for (const r of xml.matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const no = Number(atr(r[1], 'r')) || baris.length + 1;
      const isi = [];
      for (const c of (r[2] || '').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const ref = atr(c[1], 'r');
        const k = ref ? kolomKe(ref) : isi.length;
        if (k < 0 || k > 2000) continue;
        const t = atr(c[1], 't') || 'n';
        const dalam = c[2] || '';
        let nilai = '';
        if (t === 'inlineStr') nilai = semuaT(dalam);
        else {
          const m = /<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(dalam);
          const mentah = m ? lepas(m[1]) : '';
          if (t === 's') nilai = bersama[Number(mentah)] ?? '';
          else if (t === 'e' || mentah === '') nilai = '';
          else if (t === 'n') nilai = /^\d{16,}$/.test(mentah) ? mentah : Number(mentah);
          else nilai = mentah;
        }
        isi[k] = nilai;
      }
      for (let i = 0; i < isi.length; i++) if (isi[i] === undefined) isi[i] = '';
      if (no - 1 >= baris.length && no - baris.length < 5000) while (baris.length < no - 1) baris.push([]);
      baris.push(isi);
    }
    return baris;
  }

  async function bacaXlsx(u8) {
    const zip = bukaZip(u8);
    const ambil = async (n) => (zip.has(n) ? teks(await zip.get(n)()) : '');
    const buku = await ambil('xl/workbook.xml');
    if (!buku) throw new SalahFile('Ini bukan file Excel. Unggah laporan berformat .xlsx atau .csv.');
    const tuju = {};
    for (const m of (await ambil('xl/_rels/workbook.xml.rels')).matchAll(/<(?:\w+:)?Relationship\b([^>]*)>/g)) {
      const t = atr(m[1], 'Target') || '';
      tuju[atr(m[1], 'Id')] = t[0] === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '');
    }
    const bersama = [];
    for (const m of (await ambil('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g))
      bersama.push(semuaT(m[1] || ''));
    const hasil = [];
    for (const m of buku.matchAll(/<(?:\w+:)?sheet\b([^>]*)>/g)) {
      const jalur = tuju[atr(m[1], 'r:id') || atr(m[1], '\\w+:id')];
      if (!jalur || !zip.has(jalur)) continue;
      hasil.push({ nama: atr(m[1], 'name') || '', baris: bacaSheet(await ambil(jalur), bersama) });
    }
    return hasil;
  }

  function bacaCsv(s) {
    s = s.replace(/^\uFEFF/, '');
    const awal = s.slice(0, 8000).split(/\r?\n/).slice(0, 10).join('\n');
    const hitung = (d) => awal.split(d).length;
    const pisah = [',', ';', '\t'].sort((a, b) => hitung(b) - hitung(a))[0];
    const baris = [];
    let sel = '', isi = [], kutip = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (kutip) {
        if (c !== '"') sel += c;
        else if (s[i + 1] === '"') { sel += '"'; i++; }
        else kutip = false;
      } else if (c === '"' && sel.trim() === '') { kutip = true; sel = ''; }
      else if (c === pisah) { isi.push(sel.trim()); sel = ''; }
      else if (c === '\n') { isi.push(sel.trim()); baris.push(isi); isi = []; sel = ''; }
      else if (c !== '\r') sel += c;
    }
    if (sel !== '' || isi.length) { isi.push(sel.trim()); baris.push(isi); }
    return [{ nama: 'CSV', baris }];
  }

  LB.bacaFile = async function (nama, buf) {
    const u8 = new Uint8Array(buf);
    if (!u8.length) throw new SalahFile('File ini kosong.');
    if (u8.length > BATAS_FILE) throw new SalahFile('File ini lebih dari 40 MB. Unduh laporan untuk rentang tanggal yang lebih pendek.');
    if (u8[0] === 0x50 && u8[1] === 0x4b) return bacaXlsx(u8);
    if (u8[0] === 0xd0 && u8[1] === 0xcf)
      throw new SalahFile('Ini file Excel format lama (.xls) atau dikunci sandi. Buka di Excel, lalu simpan sebagai .xlsx tanpa sandi.');
    if (u8[0] === 0x25 && u8[1] === 0x50) throw new SalahFile('Ini file PDF. Unduh laporan versi Excel atau CSV.');
    if (u8.subarray(0, 2000).includes(0)) throw new SalahFile('Jenis file ini tidak bisa dibaca. Unggah laporan berformat .xlsx atau .csv.');
    return bacaCsv(teks(u8));
  };

  /* "Rp 45.000", "45,000.00", "IDR 45000", "45rb", -1250 -> angka. Tidak terbaca -> NaN. */
  LB.angka = function (x) {
    if (typeof x === 'number') return x;
    let s = String(x ?? '').trim();
    if (!s) return NaN;
    const minus = /^\(.*\)$/.test(s) || /^[^\d]*[-\u2212]/.test(s);
    let kali = 1;
    if (/\d\s*(rb|ribu|k)\s*$/i.test(s)) kali = 1000;
    else if (/\d\s*(jt|juta)\s*$/i.test(s)) kali = 1e6;
    else if (/^[^\d]*\d(?:\.\d+)?e\+?\d+$/i.test(s)) return Number(s.replace(/^[^\d-]*/, ''));
    s = s.replace(/^(rp|idr)\.?\s*/i, '').replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
    if (!/\d/.test(s)) return NaN;
    const t = s.lastIndexOf('.'), k = s.lastIndexOf(',');
    if (t >= 0 && k >= 0) s = t > k ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
    else if (kali === 1 && /^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
    else if ((s.match(/[.,]/g) || []).length > 1) s = s.replace(/[.,]/g, '');
    else s = s.replace(',', '.');
    const n = Number(s) * kali;
    return minus ? -n : n;
  };
})(typeof window !== 'undefined' ? window : globalThis);
