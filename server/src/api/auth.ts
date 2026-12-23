import { randomUUID } from "node:crypto";
import type { CookieOptions, Response } from "express";
import { z } from "zod";
import { ACCESS_SECONDS, deviceName, REFRESH_DAYS } from "../auth/sessions.ts";
import { isDuplicate, type User } from "../db.ts";
import { Problem } from "../errors.ts";
import { codeMail, existsMail } from "../mail/messages.ts";
import type { Mail } from "../mail/mailer.ts";
import type { Services } from "../services.ts";
import { endpoint, type Context } from "./endpoint.ts";
import * as schemas from "./schemas.ts";

const COOKIE = "nawl_refresh";

const cookieOptions = ({ config }: Services): CookieOptions => ({ httpOnly: true, sameSite: "strict", secure: config.PUBLIC_URL.startsWith("https:"), path: "/api/v1/auth" });

export function readCookie(header: string | undefined): string | undefined {
  return header?.split(/;\s*/).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
}

const view = (user: User) => ({ id: user._id, email: user.email, createdAt: user.createdAt.toISOString() });

async function answer({ services, response }: { services: Services; response: Response }, user: User, started: { identity: { userId: string; sessionId: string }; refreshToken: string }) {
  response.cookie(COOKIE, started.refreshToken, { ...cookieOptions(services), maxAge: REFRESH_DAYS * 86_400_000 });
  return { accessToken: await services.sessions.accessToken(started.identity), expiresIn: ACCESS_SECONDS, account: view(user) };
}

async function signIn(context: Context<unknown, unknown>, user: User) {
  return answer(context, user, await context.services.sessions.start(user._id, deviceName(context.request.get("user-agent"))));
}

/** After the answer, so that its timing says nothing about whether the address is known. */
function sendLater({ mailer }: Services, mail: Mail): void {
  setImmediate(() => mailer.send(mail).catch((error: unknown) => console.error("The mail could not be sent:", error instanceof Error ? error.message : error)));
}

function needMail({ mailer }: Services): void {
  if (!mailer.delivers) throw new Problem(503, "no_mail", "This server cannot send email, so it cannot create accounts or reset passwords.");
}

const code = z.string().regex(/^\d{6}$/, "has six digits");
const byAddress = (max: number, minutes = 15) => ({ minutes, max });

export const authEndpoints = [
  endpoint({
    method: "post", path: "/auth/register", tag: "Sign-in", access: "public",
    summary: "Ask for an account",
    description: "Sends a six-digit code. The answer is the same when the address already has an account; its owner is told by email instead.",
    limits: [byAddress(20, 60)],
    body: z.strictObject({ email: schemas.email, password: schemas.newPassword, language: schemas.language }),
    success: { status: 202, description: "A message is on its way", schema: schemas.ticket },
    problems: { no_mail: "The server has no way to send email" },
    async handle({ services, body: { email, password, language } }) {
      needMail(services);
      const passwordHash = await services.passwords.hash(password);
      const known = await services.database.users.findOne({ email }, { projection: { _id: 1 } });
      const issued = await services.tickets.issue({ purpose: "register", email, language, passwordHash });
      if (!issued) return { ticket: services.tickets.decoy() };
      sendLater(services, known ? existsMail(email, language) : codeMail("register", email, language, issued.code));
      return { ticket: known ? services.tickets.decoy() : issued.ticket };
    },
  }),
  endpoint({
    method: "post", path: "/auth/register/confirm", tag: "Sign-in", access: "public",
    summary: "Create the account with the code",
    limits: [byAddress(40)],
    body: z.strictObject({ ticket: z.string().max(64), code }),
    success: { status: 201, description: "Signed in", schema: schemas.signedIn },
    problems: { wrong_code: "The code is wrong, used or expired" },
    async handle(context) {
      const { services, body } = context;
      const { email, passwordHash, language } = await services.tickets.redeem("register", body.ticket, body.code);
      const user: User = { _id: randomUUID(), email, passwordHash: passwordHash!, language, createdAt: new Date() };
      try {
        await services.database.users.insertOne(user);
      } catch (error) {
        if (isDuplicate(error)) throw new Problem(409, "account_exists", "This address got an account in the meantime. Sign in instead.");
        throw error;
      }
      return signIn(context, user);
    },
  }),
  endpoint({
    method: "post", path: "/auth/login", tag: "Sign-in", access: "public",
    summary: "Sign in",
    limits: [byAddress(50), { minutes: 15, max: 10, by: "email", failuresOnly: true }],
    body: z.strictObject({ email: schemas.email, password: z.string().max(200) }),
    success: { status: 200, description: "Signed in. The refresh token is in an HttpOnly cookie.", schema: schemas.signedIn },
    problems: { wrong_credentials: "The email or the password is wrong" },
    async handle(context) {
      const { services, body } = context;
      const user = await services.database.users.findOne({ email: body.email });
      if (!(await services.passwords.check(body.password, user?.passwordHash)) || !user) throw new Problem(401, "wrong_credentials", "The email or the password is wrong.");
      return signIn(context, user);
    },
  }),
  endpoint({
    method: "post", path: "/auth/refresh", tag: "Sign-in", access: "public",
    summary: "Get a new access token",
    description: "Uses the cookie and replaces it. A refresh token that comes back after its replacement was used ends the session.",
    limits: [byAddress(300)],
    success: { status: 200, description: "A new access token", schema: schemas.signedIn },
    problems: { signed_out: "The session has ended" },
    async handle(context) {
      const { services, request, response } = context;
      const presented = readCookie(request.get("cookie"));
      const refreshed = presented ? await services.sessions.refresh(presented) : null;
      const user = refreshed && (await services.database.users.findOne({ _id: refreshed.identity.userId }));
      if (!refreshed || !user) {
        if (presented) response.clearCookie(COOKIE, cookieOptions(services));
        throw new Problem(401, "signed_out", "You are signed out. Sign in again.");
      }
      return answer(context, user, refreshed);
    },
  }),
  endpoint({
    method: "post", path: "/auth/logout", tag: "Sign-in", access: "public",
    summary: "Sign out this device",
    success: { status: 204, description: "Signed out" },
    async handle({ services, request, response }) {
      const presented = readCookie(request.get("cookie"));
      const session = presented ? await services.sessions.endByToken(presented) : null;
      if (session) services.hub.signOut(session.userId, [session._id]);
      response.clearCookie(COOKIE, cookieOptions(services));
    },
  }),
  endpoint({
    method: "post", path: "/auth/reset", tag: "Sign-in", access: "public",
    summary: "Ask for a code to set a new password",
    description: "The answer is the same whether or not the address has an account.",
    limits: [byAddress(20, 60)],
    body: z.strictObject({ email: schemas.email, language: schemas.language }),
    success: { status: 202, description: "If the account exists, a message is on its way", schema: schemas.ticket },
    async handle({ services, body: { email, language } }) {
      needMail(services);
      const known = await services.database.users.findOne({ email }, { projection: { _id: 1 } });
      // An unknown address gets a ticket too, only no mail. Skipping it would answer faster and give the secret away.
      const issued = await services.tickets.issue({ purpose: "reset", email, language });
      if (issued && known) sendLater(services, codeMail("reset", email, language, issued.code));
      return { ticket: issued?.ticket ?? services.tickets.decoy() };
    },
  }),
  endpoint({
    method: "post", path: "/auth/reset/confirm", tag: "Sign-in", access: "public",
    summary: "Set a new password with the code",
    description: "Signs out every device. API keys and the calendar address keep working until you remove them.",
    limits: [byAddress(40)],
    body: z.strictObject({ ticket: z.string().max(64), code, password: schemas.newPassword }),
    success: { status: 200, description: "Signed in", schema: schemas.signedIn },
    problems: { wrong_code: "The code is wrong, used or expired" },
    async handle(context) {
      const { services, body } = context;
      const { email } = await services.tickets.redeem("reset", body.ticket, body.code);
      const user = await services.database.users.findOneAndUpdate({ email }, { $set: { passwordHash: await services.passwords.hash(body.password) } }, { returnDocument: "after" });
      if (!user) throw new Problem(400, "wrong_code", "The code is wrong or has expired.");
      services.hub.signOut(user._id, await services.sessions.endAll(user._id));
      return signIn(context, user);
    },
  }),
];
