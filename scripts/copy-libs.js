/* Menyalin library offline ke www/lib. Dijalankan lewat `npm run libs` (juga di GitHub Actions). */
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), out = path.join(root, "www", "lib");
const req = (p, paths) => require.resolve(p, { paths: paths || [root] });
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); console.log("  +", path.relative(root, to)); };

// Wajib: Excel & PDF
copy(path.join(root, "node_modules/xlsx/dist/xlsx.full.min.js"), path.join(out, "xlsx.full.min.js"));
copy(path.join(root, "node_modules/jspdf/dist/jspdf.umd.min.js"), path.join(out, "jspdf.umd.min.js"));

// Pemindai struk (OCR offline). Bila gagal, aplikasi tetap jalan dan menampilkan pesan "belum terpasang".
try {
  const dir = path.join(out, "tesseract");
  const tjs = path.dirname(req("tesseract.js/package.json"));
  const core = path.dirname(req("tesseract.js-core/package.json", [tjs, root]));
  copy(path.join(tjs, "dist/tesseract.min.js"), path.join(dir, "tesseract.min.js"));
  copy(path.join(tjs, "dist/worker.min.js"), path.join(dir, "worker.min.js"));
  // Inti OCR (WASM tertanam). Hanya varian LSTM; SIMD dipilih otomatis bila didukung HP.
  const cores = fs.readdirSync(core).filter((f) => /^tesseract-core(-simd)?-lstm\.wasm\.js$/.test(f));
  if (cores.length < 2) throw new Error("berkas inti OCR tidak lengkap: " + cores.join(", "));
  cores.forEach((f) => copy(path.join(core, f), path.join(dir, f)));
  copy(path.join(root, "vendor/ocr/ind.traineddata.gz"), path.join(dir, "lang/ind.traineddata.gz"));
} catch (e) {
  console.log("::warning::Pemindai struk tidak dipasang: " + e.message);
}
