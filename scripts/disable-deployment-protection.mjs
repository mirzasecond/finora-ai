/**
 * Matikan "Vercel Authentication" (deployment protection) untuk project ini
 * agar aplikasi bisa diakses publik pada Production.
 *
 * Memakai token yang sudah tersimpan oleh Vercel CLI di mesin ini
 * (~/.local/share/com.vercel.cli/auth.json). Token TIDAK pernah dicetak.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

// Nama project & slug team dibaca dari .vercel/project.json (hasil `vercel link`)
// supaya tidak ada identitas akun yang tertulis di dalam kode.
function linkedProject() {
  try {
    const linked = JSON.parse(readFileSync(".vercel/project.json", "utf8"));
    return { name: linked.projectName ?? null, team: linked.orgId ?? null, projectId: linked.projectId ?? null };
  } catch {
    return { name: null, team: null, projectId: null };
  }
}

const linked = linkedProject();
const PROJECT_NAME = process.argv[2] ?? linked.name;
const TEAM_SLUG = process.argv[3] ?? null;
if (!PROJECT_NAME) {
  console.error("Nama project tidak diketahui. Jalankan `vercel link` dulu atau: node scripts/disable-deployment-protection.mjs <project> [team-slug]");
  process.exit(1);
}

const authPath = path.join(homedir(), ".local/share/com.vercel.cli/auth.json");

function projectQuery() {
  return TEAM_SLUG ? `?slug=${encodeURIComponent(TEAM_SLUG)}` : "";
}

async function request(method, endpoint, body) {
  const token = JSON.parse(readFileSync(authPath, "utf8")).token;
  if (!token) throw new Error("Token CLI tidak ditemukan — jalankan `vercel login` dulu.");

  const response = await fetch(`https://api.vercel.com${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${method} ${endpoint} → ${response.status}: ${payload?.error?.message ?? "unknown"}`);
  }
  return payload;
}

async function main() {
  const project = await request(
    "GET",
    `/v9/projects/${encodeURIComponent(PROJECT_NAME)}${projectQuery()}`,
  );
  console.log(`Project: ${project.name} (id ${project.id})`);
  console.log(
    `Proteksi saat ini → sso: ${project.ssoProtection ? project.ssoProtection.deploymentType : "off"} · password: ${
      project.passwordProtection ? project.passwordProtection.deploymentType : "off"
    }`,
  );

  if (!project.ssoProtection) {
    console.log("Sudah publik untuk Production — tidak ada perubahan.");
    return;
  }

  const updated = await request("PATCH", `/v9/projects/${project.id}${projectQuery()}`, {
    ssoProtection: null,
  });

  console.log(
    `Setelah perubahan → sso: ${updated.ssoProtection ? updated.ssoProtection.deploymentType : "off"} · password: ${
      updated.passwordProtection ? updated.passwordProtection.deploymentType : "off"
    }`,
  );
  console.log("Aplikasi sekarang dapat diakses publik pada domain produksi.");
}

main().catch((error) => {
  console.error("Gagal:", error.message);
  process.exit(1);
});
