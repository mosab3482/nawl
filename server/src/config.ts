import { z } from "zod";

const optional = z.preprocess((value) => (value === "" ? undefined : value), z.string().optional());

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().min(0).max(65_535).default(4100),
  MONGO_URL: z.string().regex(/^mongodb(\+srv)?:\/\//).default("mongodb://127.0.0.1:27017/nawl"),
  /** The address people open. Decides whether the sign-in cookie is limited to HTTPS. */
  PUBLIC_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:4100"),
  /** Signs access tokens and codes. While trying Nawl out, a random one is made once and kept in the database. */
  APP_SECRET: optional.pipe(z.string().min(32, "must have at least 32 characters").optional()),
  /** The work of checking a password, as a power of two. 15 takes a moment and 32 MB of memory. */
  PASSWORD_COST: z.coerce.number().int().min(10).max(20).default(15),
  /** How many proxies stand in front of the app. Needed to limit requests by the visitor's address. */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  /** smtp://user:password@host:587 */
  SMTP_URL: optional.pipe(z.url({ protocol: /^smtps?$/ }).optional()),
  MAIL_FROM: optional.pipe(z.string().default("Nawl <nawl@localhost>")),
  /** Where test mail can be read. The app shows a link to it. Only for trying Nawl on your own machine. */
  MAIL_INBOX_URL: optional.pipe(z.url().optional()),
}).refine(({ NODE_ENV, APP_SECRET }) => NODE_ENV !== "production" || APP_SECRET !== undefined, {
  path: ["APP_SECRET"],
  message: "is required in production, so that a copy of the database is not enough to sign in as someone else",
  when: () => true,
});

export type Config = z.infer<typeof schema>;

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // Render tells the app its address, so nobody has to type it there.
  const result = schema.safeParse({ ...env, PUBLIC_URL: env.PUBLIC_URL || env.RENDER_EXTERNAL_URL });
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`The configuration is not valid:\n${problems.join("\n")}`);
}
