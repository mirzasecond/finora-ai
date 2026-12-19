/**
 * Uji unggah dokumen ke deployment produksi + tampilkan status & body mentah.
 *   node scripts/scan-probe.mjs <baseUrl>
 */
import sharp from "sharp";

const BASE = process.argv[2];
if (!BASE) throw new Error("baseUrl wajib");

async function login(email, password) {
  const response = await fetch(`${BASE}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password }),
  });
  const cookies = (response.headers.getSetCookie?.() ?? []).map((cookie) => cookie.split(";")[0]).join("; ");
  if (!response.ok) throw new Error(`login gagal: ${response.status} ${await response.text()}`);
  return cookies;
}

async function main() {
  const email = `probe-${Date.now()}@finora.test`;
  const password = "RahasiaKuat123";

  const signUp = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: BASE },
    body: JSON.stringify({ name: "Probe", email, password }),
  });
  console.log("sign-up:", signUp.status);
  const cookies = (signUp.headers.getSetCookie?.() ?? []).map((cookie) => cookie.split(";")[0]).join("; ");

  const png = await sharp({
    create: { width: 400, height: 300, channels: 3, background: "#ffffff" },
  })
    .png()
    .toBuffer();

  const form = new FormData();
  form.append("file", new Blob([png], { type: "image/png" }), "kosong.png");

  const started = Date.now();
  const upload = await fetch(`${BASE}/api/scan`, {
    method: "POST",
    headers: { cookie: cookies, origin: BASE },
    body: form,
  });
  const body = await upload.text();
  console.log(`upload: ${upload.status} (${Date.now() - started} ms)`);
  console.log("body:", body.slice(0, 500));

  // dokumen struk asli untuk mengukur OCR
  const lines = [
    ["INDOMARET", 34, "bold"],
    ["18/12/2026 14:32", 22, "normal"],
    ["INDOMILK 1L 18.500", 22, "normal"],
    ["ROTI TAWAR 15.000", 22, "normal"],
    ["SUBTOTAL 33.500", 22, "normal"],
    ["PPN 11% 3.685", 22, "normal"],
    ["TOTAL 37.185", 28, "bold"],
    ["TUNAI 40.000", 22, "normal"],
  ];
  let y = 60;
  const text = lines
    .map(([line, size, weight]) => {
      const el = `<text x="60" y="${y}" font-family="DejaVu Sans Mono, monospace" font-size="${size}" font-weight="${weight}" fill="#111">${line}</text>`;
      y += Number(size) + 18;
      return el;
    })
    .join("\n");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="${y + 40}"><rect width="100%" height="100%" fill="#fdfdfb"/>${text}</svg>`;
  const receipt = await sharp(Buffer.from(svg)).png().toBuffer();

  const form2 = new FormData();
  form2.append("file", new Blob([receipt], { type: "image/png" }), "struk-ocr.png");
  const started2 = Date.now();
  const upload2 = await fetch(`${BASE}/api/scan`, {
    method: "POST",
    headers: { cookie: cookies, origin: BASE },
    body: form2,
  });
  const body2 = await upload2.text();
  console.log(`upload struk: ${upload2.status} (${((Date.now() - started2) / 1000).toFixed(1)} s)`);
  console.log("body:", body2.slice(0, 700));
}

main().catch((error) => {
  console.error("probe gagal:", error.message);
  process.exit(1);
});
