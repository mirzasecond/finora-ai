import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db, schema } from "@/lib/db";
import { appUrl, authSecret, isProd, trustedOrigins } from "@/lib/env";
import { sendTransactionalEmail } from "@/lib/mailer";
import { bootstrapUser } from "@/lib/services/bootstrap";

export const auth = betterAuth({
  appName: "FINORA AI",
  baseURL: appUrl(),
  secret: authSecret(),
  trustedOrigins: trustedOrigins(),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    usePlural: true,
    transaction: true,
  }),
  advanced: {
    database: {
      generateId: () => crypto.randomUUID(),
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: false },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await sendTransactionalEmail({
        to: user.email,
        subject: "Reset password FINORA AI",
        body: `Halo ${user.name},\n\nKami menerima permintaan reset password untuk akun FINORA AI Anda.\n\nBuka tautan berikut untuk membuat password baru (berlaku 60 menit):\n${url}\n\nJika Anda tidak meminta perubahan ini, abaikan email ini.`,
      });
    },
  },
  rateLimit: {
    enabled: isProd && process.env.AUTH_RATE_LIMIT !== "off",
    window: 60,
    max: 80,
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await bootstrapUser(user.id, user.name);
        },
      },
    },
  },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
