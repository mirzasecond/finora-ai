# ============================================================================
# FINORA AI — deploy ke Vercel + Neon
#
#   ./scripts/deploy.sh                 # build + migrate + deploy produksi
#   ./scripts/deploy.sh --skip-migrate  # hanya deploy
#
# Prasyarat (dijalankan sekali):
#   vercel login
#   vercel link --yes --project finora-ai
#   vercel env add DATABASE_URL production      # tempel connection string Neon
#   vercel env add BETTER_AUTH_SECRET production
#   vercel env add NEXT_PUBLIC_APP_URL production
#   vercel env pull .env.local                  # agar migrasi bisa jalan lokal
# ============================================================================
set -euo pipefail

cd "$(dirname "$0")/.."

SKIP_MIGRATE=0
for arg in "$@"; do
  [[ "$arg" == "--skip-migrate" ]] && SKIP_MIGRATE=1
done

log() { printf '\n\033[1;32m▸ %s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31m✗ %s\033[0m\n' "$1"; exit 1; }

command -v vercel >/dev/null || fail "Vercel CLI tidak ditemukan."

log "Memeriksa autentikasi Vercel"
vercel whoami >/dev/null 2>&1 || fail "Belum login. Jalankan: vercel login"
vercel whoami 2>/dev/null | tail -1

log "Memeriksa variabel lingkungan wajib di Vercel"
envs=$(vercel env ls production 2>/dev/null || true)
for key in DATABASE_URL BETTER_AUTH_SECRET NEXT_PUBLIC_APP_URL; do
  grep -q "$key" <<<"$envs" || fail "Variabel $key belum diatur di environment production."
done
echo "  DATABASE_URL · BETTER_AUTH_SECRET · NEXT_PUBLIC_APP_URL ✓"

log "Menjalankan pemeriksaan lokal (typecheck · lint · test · build)"
npm run verify

if [[ "$SKIP_MIGRATE" == "0" ]]; then
  log "Menerapkan migrasi ke database produksi"
  vercel env pull .env.local --yes >/dev/null
  npm run db:migrate
fi

log "Deploy ke Vercel (production)"
url=$(vercel --prod --yes 2>&1 | tee /tmp/finora-deploy.log | grep -Eo 'https://[a-zA-Z0-9._-]+\.vercel\.app' | tail -1)
[[ -n "${url:-}" ]] || fail "URL produksi tidak terdeteksi. Lihat /tmp/finora-deploy.log"

log "Verifikasi pasca-deploy: $url"
status_login=$(curl -s -o /dev/null -w '%{http_code}' "$url/login")
status_dash=$(curl -s -o /dev/null -w '%{http_code}' "$url/dashboard")
echo "  /login     → $status_login (harus 200)"
echo "  /dashboard → $status_dash (harus 307/308 redirect ke /login)"

[[ "$status_login" == "200" ]] || fail "Aplikasi tidak merespons dengan benar."
[[ "$status_dash" =~ ^30[78]$ ]] || fail "Proteksi halaman terautentikasi tidak aktif."

log "Selesai. Aplikasi live di $url"
echo "  Uji alur end-to-end: npm run smoke -- $url   (membuat satu akun uji di database Anda)"
