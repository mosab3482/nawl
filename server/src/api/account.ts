import { randomUUID } from "node:crypto";
import { z } from "zod";
import { randomToken, sha256 } from "../auth/crypto.ts";
import type { User } from "../db.ts";
import { notFound, Problem } from "../errors.ts";
import { endpoint, KEY_PREFIX, type Context } from "./endpoint.ts";
import * as schemas from "./schemas.ts";

async function confirmedUser({ services, caller }: Context<unknown, unknown>, password: string): Promise<User> {
  const user = await services.database.users.findOne({ _id: caller.userId });
  if (!(await services.passwords.check(password, user?.passwordHash)) || !user) throw new Problem(403, "wrong_password", "The current password is wrong.");
  return user;
}

const keyView = z.object({ id: z.string(), name: z.string(), scope: z.enum(["read", "write"]), createdAt: z.string(), lastUsedAt: z.string().nullable() });
const guessing = [{ minutes: 15, max: 20 }];

export const accountEndpoints = [
  endpoint({
    method: "get", path: "/sessions", tag: "Account", access: "account",
    summary: "The devices that are signed in",
    success: { status: 200, description: "The sessions, most recent first", schema: z.array(z.object({ id: z.string(), device: z.string(), current: z.boolean(), createdAt: z.string(), lastSeenAt: z.string() })) },
    async handle({ services, caller }) {
      const sessions = await services.sessions.list(caller.userId);
      return sessions.map(({ _id, device, createdAt, lastSeenAt }) => ({ id: _id, device, current: _id === caller.sessionId, createdAt, lastSeenAt }));
    },
  }),
  endpoint({
    method: "delete", path: "/sessions/:id", tag: "Account", access: "account",
    summary: "Sign out a device",
    description: "An open tab signs out at once. An access token it already holds stops working within five minutes.",
    success: { status: 204, description: "Signed out" },
    async handle({ services, caller, params }) {
      if (!(await services.sessions.end(caller.userId, params.id!))) throw notFound("session");
      services.hub.signOut(caller.userId, [params.id!]);
    },
  }),
  endpoint({
    method: "post", path: "/account/password", tag: "Account", access: "account",
    summary: "Change the password",
    description: "Signs out every other device. API keys and the calendar address keep working until you remove them.",
    limits: guessing,
    body: z.strictObject({ current: z.string().max(200), next: schemas.newPassword }),
    success: { status: 204, description: "Changed" },
    async handle(context) {
      const { services, caller, body } = context;
      const user = await confirmedUser(context, body.current);
      await services.database.users.updateOne({ _id: user._id }, { $set: { passwordHash: await services.passwords.hash(body.next) } });
      services.hub.signOut(user._id, await services.sessions.endAll(user._id, caller.sessionId ?? undefined));
    },
  }),
  endpoint({
    method: "post", path: "/account/delete", tag: "Account", access: "account",
    summary: "Delete the account and everything in it",
    limits: guessing,
    body: z.strictObject({ password: z.string().max(200) }),
    success: { status: 204, description: "Deleted" },
    async handle(context) {
      const { services: { database, sessions, hub }, body } = context;
      const { _id: userId, email } = await confirmedUser(context, body.password);
      hub.signOut(userId, await sessions.endAll(userId));
      await database.users.deleteOne({ _id: userId });
      await Promise.all([
        database.keys.deleteMany({ userId }),
        database.tickets.deleteMany({ email }),
        database.log.deleteMany({ workspace: userId }),
        database.entities.deleteMany({ workspace: userId }),
        database.workspaces.deleteOne({ _id: userId }),
      ]);
    },
  }),
  endpoint({
    method: "get", path: "/keys", tag: "Account", access: "account",
    summary: "API keys",
    success: { status: 200, description: "The keys, without their secret", schema: z.array(keyView) },
    async handle({ services, caller }) {
      const keys = await services.database.keys.find({ userId: caller.userId }).sort({ createdAt: -1 }).toArray();
      return keys.map(({ _id, name, scope, createdAt, lastUsedAt }) => ({ id: _id, name, scope, createdAt, lastUsedAt }));
    },
  }),
  endpoint({
    method: "post", path: "/keys", tag: "Account", access: "account",
    summary: "Make an API key",
    body: z.strictObject({ name: z.string().trim().min(1).max(60), scope: z.enum(["read", "write"]) }),
    success: { status: 201, description: "The key. It is shown this once.", schema: keyView.extend({ key: z.string() }) },
    async handle({ services, caller, body }) {
      if ((await services.database.keys.countDocuments({ userId: caller.userId })) >= 20) throw new Problem(409, "too_many_keys", "You can have 20 keys. Remove one first.");
      const key = KEY_PREFIX + randomToken();
      const createdAt = new Date();
      const id = randomUUID();
      await services.database.keys.insertOne({ _id: id, userId: caller.userId, hash: sha256(key), ...body, createdAt, lastUsedAt: null });
      return { id, ...body, createdAt, lastUsedAt: null, key };
    },
  }),
  endpoint({
    method: "delete", path: "/keys/:id", tag: "Account", access: "account",
    summary: "Remove an API key",
    success: { status: 204, description: "Removed" },
    async handle({ services, caller, params }) {
      const { deletedCount } = await services.database.keys.deleteOne({ _id: params.id!, userId: caller.userId });
      if (deletedCount === 0) throw notFound("key");
    },
  }),
  endpoint({
    method: "get", path: "/calendar", tag: "Account", access: "account",
    summary: "Whether a calendar address exists",
    success: { status: 200, description: "The state", schema: z.object({ active: z.boolean() }) },
    async handle({ services, caller }) {
      const user = await services.database.users.findOne({ _id: caller.userId }, { projection: { calendarHash: 1 } });
      return { active: user?.calendarHash !== undefined };
    },
  }),
  endpoint({
    method: "post", path: "/calendar", tag: "Account", access: "account",
    summary: "Make a calendar address",
    description: "Any calendar app can subscribe to it. Making a new one stops the old one.",
    success: { status: 201, description: "The address. It is shown this once.", schema: z.object({ url: z.string() }) },
    async handle({ services, caller }) {
      const token = randomToken();
      await services.database.users.updateOne({ _id: caller.userId }, { $set: { calendarHash: sha256(token) } });
      return { url: `${services.config.PUBLIC_URL.replace(/\/$/, "")}/calendar/${token}.ics` };
    },
  }),
  endpoint({
    method: "delete", path: "/calendar", tag: "Account", access: "account",
    summary: "Stop the calendar address",
    success: { status: 204, description: "Stopped" },
    async handle({ services, caller }) {
      await services.database.users.updateOne({ _id: caller.userId }, { $unset: { calendarHash: "" } });
    },
  }),
];
