/* Pemindai struk: OCR di perangkat (Tesseract.js, offline) + pembaca isi struk berbahasa Indonesia.
   Receipt.parse(teks) murni (tanpa DOM) sehingga mudah diuji. Receipt.scan(file) menjalankan OCR. */
(function (root) {
  "use strict";

  /* ---------- Angka ---------- */
  /* Ubah "25.000", "1,234,567", "Rp 12.500,00" menjadi angka. dec = jumlah desimal mata uang (IDR = 0). */
  function parseAmount(tok, dec) {
    var s = String(tok).replace(/[Oo](?=[\d.,]|$)/g, "0").replace(/^[^\d]+|[^\d]+$/g, "");
    if (!s || !/\d/.test(s)) return null;
    var m;
    if (/^\d{1,3}([.,]\d{3})+([.,]\d{1,2})?$/.test(s)) {
      var tail = s.match(/[.,](\d{1,2})$/);
      if (tail && !/[.,]\d{3}$/.test(s)) { var head = s.slice(0, s.length - tail[0].length); return round(parseFloat(head.replace(/[.,]/g, "")) + (dec ? parseFloat("0." + tail[1]) : 0), dec); }
      return parseFloat(s.replace(/[.,]/g, ""));
    }
    if ((m = s.match(/^(\d+)[.,](\d{1,2})$/))) return round(parseFloat(m[1]) + (dec ? parseFloat("0." + m[2]) : 0), dec);
    if (/^\d+$/.test(s)) return parseFloat(s);
    return null;
  }
  function round(n, dec) { var f = Math.pow(10, dec || 0); return Math.round(n * f) / f; }

  /* Semua angka dalam satu baris, dari kiri ke kanan */
  function numbersIn(line, dec) {
    var out = [], re = /\d[\dOo.,]*/g, m;
    while ((m = re.exec(line))) {
      var tok = m[0].replace(/[.,]+$/, "");
      if (tok.replace(/\D/g, "").length > 10) continue;           // nomor telepon / barcode
      var v = parseAmount(tok, dec);
      if (v !== null) out.push(v);
    }
    return out;
  }

  /* ---------- Tanggal ---------- */
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
  function iso(y, m, d, now) {
    if (y < 100) y += 2000;
    if (y < 2000 || m < 1 || m > 12 || d < 1 || d > 31) return null;
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCMonth() !== m - 1) return null;
    if (dt.getTime() > now.getTime() + 2 * 864e5) return null;      // tanggal di masa depan = salah baca
    return dt.toISOString().slice(0, 10);
  }
  function findDate(text, now) {
    var m, re = /(?<!\d)(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4}|\d{2})(?!\d)/g;
    while ((m = re.exec(text))) {
      var r = iso(+m[3], +m[2], +m[1], now) || iso(+m[3], +m[1], +m[2], now);
      if (r) return r;
    }
    re = /(?<!\d)(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})(?!\d)/g;
    while ((m = re.exec(text))) { var r2 = iso(+m[1], +m[2], +m[3], now); if (r2) return r2; }
    re = /(?<!\d)(\d{1,2})\s*[-\s]?\s*(jan|feb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|okt|oct|nov|des|dec)[a-z]*\.?[\s,\-]*(\d{4}|\d{2})(?!\d)/gi;
    while ((m = re.exec(text))) { var r3 = iso(+m[3], MON[m[2].toLowerCase()], +m[1], now); if (r3) return r3; }
    return null;
  }

  /* ---------- Toko & kategori ---------- */
  var BRANDS = [
    [/indomaret/i, "Indomaret"], [/alfamart/i, "Alfamart"], [/alfamidi/i, "Alfamidi"], [/super\s*indo/i, "Superindo"], [/hypermart/i, "Hypermart"],
    [/transmart/i, "Transmart"], [/carrefour/i, "Carrefour"], [/lotte\s*mart/i, "Lotte Mart"], [/giant/i, "Giant"], [/ranch\s*market/i, "Ranch Market"],
    [/kfc/i, "KFC"], [/mc\s*donald|mcd\b/i, "McDonald's"], [/starbucks/i, "Starbucks"], [/burger\s*king/i, "Burger King"], [/pizza\s*hut/i, "Pizza Hut"],
    [/kimia\s*farma/i, "Kimia Farma"], [/guardian/i, "Guardian"], [/k-?24/i, "Apotek K-24"], [/pertamina|spbu/i, "SPBU Pertamina"], [/gojek|go-?jek/i, "Gojek"], [/grab/i, "Grab"]
  ];
  var CATS = [
    ["Transportasi", /pertamina|spbu|\bshell\b|pertalite|pertamax|\bbbm\b|parkir|\btol\b|gojek|grab|bluebird|kereta|krl|transjakarta/i],
    ["Kesehatan", /apotek|apotik|farma|k-?24|guardian|klinik|rumah sakit|\brs\b|dokter|halodoc|obat/i],
    ["Telepon", /pulsa|telkomsel|indosat|smartfren|paket data|kuota|\bxl\b/i],
    ["Hiburan", /bioskop|cinema|\bxxi\b|\bcgv\b|netflix|spotify|timezone/i],
    ["Makanan", /restoran|resto\b|cafe|café|kafe|kedai|warung|warteg|bakso|\bmie\b|nasi|ayam|kopi|coffee|bakery|roti|kfc|mcd|mcdonald|burger|pizza|starbucks|sushi|geprek|food|makan|minum|boba|chatime|es teh/i],
    ["Belanja", /indomaret|alfamart|alfamidi|supermarket|superindo|hypermart|transmart|giant|carrefour|lotte|\bmart\b|swalayan|minimarket|ranch market|\btoko\b|mall/i]
  ];
  var SKIP_NAME = /struk|nota|invoice|receipt|kasir|cashier|tanggal|date|\bno\b|telp|tel\.|phone|\bjl\b|jalan|npwp|www\.|http|terima kasih|selamat datang|welcome|faktur|bukti/i;

  function titleCase(s) { return s.toLowerCase().replace(/(^|[\s\-/.])([a-zà-ÿ])/g, function (_, a, b) { return a + b.toUpperCase(); }); }
  function findMerchant(lines) {
    var head = lines.slice(0, 14).join("\n");
    for (var i = 0; i < BRANDS.length; i++) if (BRANDS[i][0].test(head)) return BRANDS[i][1];
    for (var k = 0; k < Math.min(lines.length, 8); k++) {
      var l = lines[k].replace(/[^A-Za-z0-9&'.\-À-ÿ ]/g, " ").replace(/\s+/g, " ").trim(), letters = (l.match(/[A-Za-z]/g) || []).length;
      if (letters >= 3 && letters / l.length >= 0.6 && !SKIP_NAME.test(l)) { l = l.slice(0, 32).trim(); return l === l.toUpperCase() ? titleCase(l) : l; }
    }
    return "";
  }

  /* ---------- Total ---------- */
  var T_STRONG = /grand\s*total|total\s*bayar|total\s*pembayaran|total\s*belanja|total\s*tagihan|jumlah\s*bayar|jumlah\s*tagihan|total\s*akhir|total\s*harga|amount\s*due|total\s*due|total\s*rp|harus\s*dibayar/i;
  var T_START = /^\W*(total|jumlah|tagihan|netto|net\s*total)\b/i;
  var T_NOM = /nominal|jumlah\s*(transfer|top\s*-?\s*up|isi\s*saldo|pembayaran)|nilai\s*transfer|\bamount\b/i;
  var T_ANY = /\btotal\b/i, T_SUB = /sub\s*-?\s*total/i;
  var T_PAY = /tunai|cash|dibayar|\bbayar\b|debit|kredit|kartu|card|qris|gopay|ovo|dana|shopeepay|e-?money/i;
  var T_BAD = /biaya|admin|\bfee\b|charge|item|qty|brg|barang|pcs|diskon|disc|hemat|potongan|\bppn\b|pajak|\btax\b|service|kembali|kembalian|change|point|poin|\bsaldo\b|npwp|telp|\bhp\b|phone|\bno\b|nomor|\bid\b|ref/i;

  function findTotals(lines, dec) {
    var min = dec ? 0.01 : 100, max = dec ? 1e7 : 1e9, found = [];
    function add(v, score, why) { if (v >= min && v <= max) found.push({ v: v, score: score, why: why }); }
    lines.forEach(function (ln, i) {
      var score = 0, why = "";
      if (T_NOM.test(ln)) { score = 95; why = "nominal"; }
      else if (T_SUB.test(ln)) { score = 30; why = "subtotal"; }
      else if (T_STRONG.test(ln)) { score = 100; why = "total"; }
      else if (T_START.test(ln)) { score = 80; why = "total"; }
      else if (T_ANY.test(ln)) { score = 60; why = "total"; }
      else if (T_PAY.test(ln)) { score = 15; why = "bayar"; }
      if (!score || (score < 95 && T_BAD.test(ln))) return;
      var nums = numbersIn(ln, dec);
      if (!nums.length && lines[i + 1]) nums = numbersIn(lines[i + 1], dec).slice(0, 1);   // kolom angka terpisah ke baris berikutnya
      if (nums.length) add(nums[nums.length - 1], score, why);
    });
    // Cadangan: angka terbesar pada baris yang bukan tanggal/telepon/pembayaran
    var pool = [];
    lines.forEach(function (ln) {
      if (T_PAY.test(ln) || T_BAD.test(ln) || /\d{1,2}\s*[\/\-.]\s*\d{1,2}\s*[\/\-.]\s*\d{2,4}/.test(ln) || /\d{1,2}[:.]\d{2}\s*(wib|wita|wit)?\s*$/i.test(ln)) return;
      numbersIn(ln, dec).forEach(function (v) { pool.push(v); });
    });
    pool.sort(function (a, b) { return b - a; }).slice(0, 3).forEach(function (v, i) { add(v, 5 - i, "terbesar"); });
    var seen = {}, out = [];
    found.sort(function (a, b) { return b.score - a.score || b.v - a.v; }).forEach(function (f) { if (!seen[f.v]) { seen[f.v] = 1; out.push(f); } });
    return out;
  }


  /* ---------- Bukti transfer / e-wallet / m-banking ---------- */
  var PROVIDERS = [
    [/\bbca\b/i, "BCA", "bank"], [/\bbri(mo)?\b|bank\s*rakyat/i, "BRI", "bank"], [/\bbni\b/i, "BNI", "bank"], [/mandiri|livin/i, "Mandiri", "bank"],
    [/cimb/i, "CIMB", "bank"], [/permata/i, "Permata", "bank"], [/danamon/i, "Danamon", "bank"], [/\bbsi\b|syariah\s*indonesia/i, "BSI", "bank"],
    [/\bbtn\b/i, "BTN", "bank"], [/\bjago\b/i, "Jago", "bank"], [/sea\s*bank/i, "SeaBank", "bank"], [/jenius/i, "Jenius", "bank"], [/\bblu\b/, "blu", "bank"],
    [/go\s*-?\s*pay/i, "GoPay", "ewallet"], [/\bovo\b/i, "OVO", "ewallet"], [/\bDANA\b/, "DANA", "ewallet"], [/shopee\s*pay/i, "ShopeePay", "ewallet"],
    [/link\s*aja/i, "LinkAja", "ewallet"], [/\bflip\b/i, "Flip", "ewallet"]
  ];
  var D_OK = /berhasil|sukses|success|no\.?\s*ref|referensi|id\s*transaksi|bukti\s*(transfer|transaksi|pembayaran)/i;
  var D_CUE = /nominal|penerima|tujuan|sumber\s*dana|top\s*-?\s*up|transfer|dana\s*masuk|kirim\s*uang|q?ris|merchant/i;

  function providersIn(text) {
    var hits = [];
    PROVIDERS.forEach(function (p) { var m = p[0].exec(text); if (m) hits.push({ at: m.index, name: p[1], type: p[2] }); });
    return hits.sort(function (a, b) { return a.at - b.at; }).map(function (h) { return { name: h.name, type: h.type }; });
  }
  function kindOf(text, provs) {
    if (!(D_OK.test(text) || (provs.length && D_CUE.test(text)))) return "receipt";
    if (/top\s*-?\s*up|isi\s*saldo|tambah\s*saldo|pengisian\s*saldo/i.test(text)) return "topup";
    if (/dana\s*masuk|transfer\s*masuk|uang\s*masuk|menerima|received|diterima\s*dari/i.test(text)) return "income";
    if (/transfer|kirim\s*uang|bi-?\s*fast|rtgs|sknbi|penerima|rekening\s*tujuan/i.test(text)) return "transfer";
    return "payment";
  }
  /* Nilai di samping label (satu baris) atau di baris berikutnya */
  function labelled(lines, labels, ok) {
    var re = new RegExp("^\\W*(" + labels + ")\\b[\\s:.\\-]*(.*)$", "i");
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(re); if (!m) continue;
      var vs = [m[2]].concat(lines[i + 1] !== undefined ? [lines[i + 1]] : []);
      for (var k = 0; k < vs.length; k++) { var v = vs[k].replace(/^[:\-\s]+/, "").trim(); if (v && (!ok || ok(v))) return v; }
    }
    return "";
  }
  var isName = function (v) { return (v.match(/[A-Za-z]/g) || []).length >= 3 && (v.match(/\d/g) || []).length < 6 && !/^(rp|idr)\b/i.test(v) && !/^(bca|bri|bni|mandiri)\s*\d/i.test(v); };
  var tidyName = function (v) { v = v.replace(/[^A-Za-z0-9&'.,\-À-ÿ ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40); return v === v.toUpperCase() ? titleCase(v) : v; };

  function findFee(lines, dec) {
    for (var i = 0; i < lines.length; i++) {
      if (!/biaya|admin|\bfee\b|charge/i.test(lines[i]) || /total\s*biaya/i.test(lines[i])) continue;
      var cand = [lines[i], lines[i + 1] || ""];
      for (var k = 0; k < 2; k++) {
        if (/gratis|free|bebas/i.test(cand[k])) return 0;
        var ns = numbersIn(cand[k], dec); if (ns.length) return ns[ns.length - 1];
        if (k === 0 && /[A-Za-z]{3,}\s*[:\-]?\s*$/.test(cand[0].replace(/rp\.?|idr/i, ""))) continue;
      }
    }
    return null;
  }

  /* ---------- Parser utama ---------- */
  function parse(text, opt) {
    opt = opt || {}; var dec = opt.dec || 0, now = opt.now || new Date();
    var lines = String(text || "").split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    var totals = findTotals(lines, dec), best = totals[0];
    var cat = "";   // nama toko (baris atas) lebih menentukan daripada isi barang
    [lines.slice(0, 6).join("\n"), lines.join("\n")].some(function (src) {
      return CATS.some(function (c) { if (c[1].test(src)) { cat = c[0]; return true; } return false; });
    });
    var all = lines.join("\n"), provs = providersIn(all), kind = kindOf(all, provs), digital = kind !== "receipt";
    var fee = digital ? findFee(lines, dec) : null, total = best ? best.v : null, nominal = totals.filter(function (t) { return t.why === "nominal"; })[0];
    if (digital) {
      if (nominal) total = nominal.v; else if (fee && total && total > fee) total = total - fee;   // "Total" sudah termasuk biaya admin
    }
    var party = digital ? tidyName(labelled(lines, kind === "income" ? "dari|pengirim|nama\\s*pengirim|diterima\\s*dari" : "penerima|nama\\s*penerima|tujuan|rekening\\s*tujuan|ke|kepada|merchant|nama\\s*merchant|dikirim\\s*ke", isName)) : "";
    var memo = digital ? labelled(lines, "berita|catatan|pesan|keterangan|notes?|deskripsi", function (v) { return /[A-Za-z]{2}/.test(v) && !/^(total|biaya|nominal|jumlah|tanggal|waktu)\b/i.test(v); }).slice(0, 60) : "";
    if (digital && kind === "payment" && /q?ris|oris/i.test(all) && !cat) cat = "Belanja";
    return {
      kind: kind,
      merchant: digital ? "" : findMerchant(lines),
      party: party,
      memo: memo,
      providers: provs,
      fee: fee,
      date: findDate(all, now),
      total: total,
      confident: !!best && best.score >= 60,
      candidates: totals.slice(0, 5).map(function (t) { return t.v; }).filter(function (v) { return v !== fee; }),
      category: cat,
      lines: lines.length
    };
  }

  /* ---------- OCR ---------- */
  var wp = null, aborted = false;
  function say(cb, p, msg) { if (cb) cb(Math.max(0, Math.min(1, p)), msg); }

  async function bitmapOf(file) {
    if (root.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { } }
    return await new Promise(function (ok, no) { var im = new Image(), u = URL.createObjectURL(file); im.onload = function () { URL.revokeObjectURL(u); ok(im); }; im.onerror = no; im.src = u; });
  }
  /* Perbesar/perkecil, jadikan abu-abu, dan regangkan kontras agar teks struk lebih terbaca */
  async function prepare(file) {
    var bm = await bitmapOf(file), w = bm.width, h = bm.height, long = Math.max(w, h), k = long > 2200 ? 2200 / long : (long < 1400 ? 1400 / long : 1);
    var c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    var g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bm, 0, 0, c.width, c.height);
    var img = g.getImageData(0, 0, c.width, c.height), d = img.data, hist = new Array(256).fill(0), i, y;
    for (i = 0; i < d.length; i += 4) { y = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = y; hist[y]++; }
    var n = c.width * c.height, lo = 0, hi = 255, a = 0, sum = 0;
    for (i = 0; i < 256; i++) sum += i * hist[i];
    if (sum / n < 115) { for (i = 0; i < d.length; i += 4) d[i] = 255 - d[i]; hist.reverse(); }   // screenshot mode gelap: teks terang -> gelap
    while (lo < 254 && (a += hist[lo]) < n * 0.02) lo++; a = 0;
    while (hi > lo + 1 && (a += hist[hi]) < n * 0.02) hi--;
    var span = Math.max(40, hi - lo);
    for (i = 0; i < d.length; i += 4) { y = Math.max(0, Math.min(255, (d[i] - lo) * 255 / span)); d[i] = d[i + 1] = d[i + 2] = y; }
    g.putImageData(img, 0, 0); return c;
  }

  /* Foto kecil (JPEG) untuk lampiran transaksi */
  async function thumb(file) {
    var bm = await bitmapOf(file), long = Math.max(bm.width, bm.height), k = Math.min(1, 1200 / long);
    var c = document.createElement("canvas"); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
    return await new Promise(function (ok) { c.toBlob(ok, "image/jpeg", 0.72); });
  }

  function getWorker(cb) {
    if (wp) return wp;
    if (!root.Tesseract) return Promise.reject(new Error("NOLIB"));
    var base = new URL("lib/tesseract/", root.location.href).href, phase = 0;
    wp = root.Tesseract.createWorker("ind", 1, {
      workerPath: base + "worker.min.js", corePath: base.replace(/\/$/, ""), langPath: base + "lang", workerBlobURL: false, cacheMethod: "none",
      logger: function (m) {
        if (m.status === "recognizing text") say(cb, 0.35 + 0.65 * m.progress, "Membaca teks struk…");
        else say(cb, 0.05 + 0.3 * (phase = Math.max(phase, m.progress || 0)), "Menyiapkan pemindai…");
      }
    }).then(function (w) { return w.setParameters({ tessedit_pageseg_mode: "4", preserve_interword_spaces: "1" }).then(function () { return w; }); })
      .catch(function (e) { wp = null; throw e; });
    return wp;
  }

  function cancel() { aborted = true; if (wp) { var p = wp; wp = null; p.then(function (w) { return w.terminate(); }).catch(function () { }); } }

  /* file foto -> {text, merchant, date, total, candidates, category} */
  async function scan(file, cb, opt) {
    aborted = false; say(cb, 0.02, "Menyiapkan foto…");
    var canvas = await prepare(file); if (aborted) throw new Error("ABORT");
    var timer, w = await Promise.race([getWorker(cb), new Promise(function (_, no) { timer = setTimeout(function () { no(new Error("TIMEOUT")); }, 60000); })]);
    clearTimeout(timer); if (aborted) throw new Error("ABORT");
    var r = await w.recognize(canvas); if (aborted) throw new Error("ABORT");
    say(cb, 1, "Selesai");
    var out = parse(r.data.text, opt); out.text = r.data.text; return out;
  }

  root.Receipt = { thumb: thumb, parse: parse, parseAmount: parseAmount, scan: scan, cancel: cancel, available: function () { return !!root.Tesseract; } };
})(typeof window !== "undefined" ? window : globalThis);
