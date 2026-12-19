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

export const appUrl = () =>
  optionalEnv("NEXT_PUBLIC_APP_URL") ??
  (optionalEnv("VERCEL_URL") ? `https://${optionalEnv("VERCEL_URL")}` : "http://localhost:3000");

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

export const storageConfig = () => ({
  blobToken: optionalEnv("BLOB_READ_WRITE_TOKEN"),
  localRoot: optionalEnv("LOCAL_STORAGE_DIR") ?? `${process.cwd()}/.storage`,
  maxUploadMb: Number(optionalEnv("MAX_RECEIPT_MB") ?? "12"),
});

export const emailConfig = () => ({
  resendApiKey: optionalEnv("RESEND_API_KEY"),
  from: optionalEnv("MAIL_FROM") ?? "FINORA AI <no-reply@finora.local>",
});

export const isEmailConfigured = () => Boolean(optionalEnv("RESEND_API_KEY"));
