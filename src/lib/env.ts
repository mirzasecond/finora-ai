import { tmpdir } from "node:os";

/**
 * Environment access helpers.
 *
 * Credentials are read lazily so the application builds without secrets and
 * never imports a secret into client bundles (only `NEXT_PUBLIC_*` is public).
 */

export const isProd = process.env.NODE_ENV === "production";

export function optionalEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

export function requiredEnv(name: string): string {
  const value = optionalEnv(name);
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/**
 * URL publik aplikasi.
 *
 * Urutan: NEXT_PUBLIC_APP_URL → domain produksi project Vercel
 * (VERCEL_PROJECT_PRODUCTION_URL) → URL deployment → localhost. Dengan begitu
 * deployment di Vercel tetap benar walau NEXT_PUBLIC_APP_URL belum diisi.
 */
export const appUrl = () => {
  const explicit = optionalEnv("NEXT_PUBLIC_APP_URL");
  if (explicit) return explicit.startsWith("http") ? explicit : `https://${explicit}`;

  const vercelHosts = [
    optionalEnv("VERCEL_PROJECT_PRODUCTION_URL"),
    optionalEnv("VERCEL_BRANCH_URL"),
    optionalEnv("VERCEL_URL"),
  ].filter(Boolean) as string[];

  if (vercelHosts.length) return `https://${vercelHosts[0]}`;
  return "http://localhost:3000";
};

/** Semua origin yang sah untuk Better Auth (domain + URL deployment). */
export const trustedOrigins = () => {
  const origins = new Set<string>([appUrl()]);
  for (const key of ["VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_BRANCH_URL", "VERCEL_URL", "NEXT_PUBLIC_APP_URL"]) {
    const value = optionalEnv(key);
    if (value) origins.add(value.startsWith("http") ? value : `https://${value}`);
  }
  if (process.env.NODE_ENV !== "production") origins.add("http://localhost:3000");
  return [...origins];
};

export const authSecret = () => {
  const secret = optionalEnv("BETTER_AUTH_SECRET");
  if (secret) return secret;
  if (isProd) throw new Error("BETTER_AUTH_SECRET must be configured in production.");
  return "finora-development-secret-do-not-use-in-production";
};

export const aiConfig = () => ({
  apiKey: optionalEnv("OPENAI_API_KEY"),
  visionModel: optionalEnv("OPENAI_VISION_MODEL") ?? "gpt-4.1-mini",
  assistantModel: optionalEnv("OPENAI_ASSISTANT_MODEL") ?? "gpt-4.1-mini",
});

export const isAiConfigured = () => Boolean(optionalEnv("OPENAI_API_KEY"));

const isServerless = () => Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

/**
 * Direktori kerja yang bisa ditulis.
 *
 * Di Vercel (serverless) filesystem project bersifat read-only, hanya /tmp yang
 * bisa ditulis — dan isinya hilang saat instance didaur ulang. Karena itu
 * penyimpanan objek (Vercel Blob) tetap wajib untuk produksi; ini hanya jaring
 * pengaman agar fitur tidak error total.
 */
export const writableRoot = () => {
  const explicit = optionalEnv("LOCAL_STORAGE_DIR");
  if (explicit) return explicit;
  if (isServerless()) return `${tmpdir()}/finora-storage`;
  return `${process.cwd()}/.storage`;
};

export const storageConfig = () => ({
  blobToken: optionalEnv("BLOB_READ_WRITE_TOKEN"),
  localRoot: writableRoot(),
  maxUploadMb: Number(optionalEnv("MAX_RECEIPT_MB") ?? "12"),
  persistent: Boolean(optionalEnv("BLOB_READ_WRITE_TOKEN")),
  serverless: isServerless(),
});

export const emailConfig = () => ({
  resendApiKey: optionalEnv("RESEND_API_KEY"),
  from: optionalEnv("MAIL_FROM") ?? "FINORA AI <no-reply@finora.local>",
});

export const isEmailConfigured = () => Boolean(optionalEnv("RESEND_API_KEY"));
