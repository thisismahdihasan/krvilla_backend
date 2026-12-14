import { z } from "zod";

// Some settings are optional: the app starts without them, and the part that needs them says it is not set up.
// An empty value counts as not set, because hosting dashboards often keep a variable with no value.
function optional<Schema extends z.ZodType>(schema: Schema) {
  return z.preprocess((value) => (value === "" ? undefined : value), schema.optional());
}

// All environment variables the app needs. The app refuses to start if one is missing or wrong.
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.url(),
  DATABASE_URL: z.url(),
  // The key that signs login cookies. Long and random, and different on every server.
  JWT_SECRET: z.string().min(32),
  // How many proxies sit in front of the app (hosting usually 1, local 0). Needed to see the real visitor IP.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  // Cloudflare R2 (private file storage for tenant documents).
  // Cloudflare shows the address with the bucket name at the end; only the part before it is kept.
  R2_ENDPOINT: z.url().transform((address) => new URL(address).origin),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
  // The owner's Telegram bot (Phase 6). The token comes from @BotFather. The chat id is the owner's own chat:
  // send /start to the bot and it replies with the number. The bot answers nobody else.
  // These three are only checked where they are used, so a typing mistake never stops the whole API.
  TELEGRAM_BOT_TOKEN: optional(z.string().trim()),
  TELEGRAM_OWNER_CHAT_ID: optional(z.string().trim()),
  // The password the hourly GitHub Action sends to run the reminders. 32 or more random characters.
  CRON_SECRET: optional(z.string().trim()),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:");
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
