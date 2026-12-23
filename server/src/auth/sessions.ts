import { randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import type { Database, Session } from "../db.ts";
import { randomToken, sha256 } from "./crypto.ts";

export const ACCESS_SECONDS = 5 * 60;
export const REFRESH_DAYS = 60;
const RETIRED_KEPT = 50;

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

/** What a request is allowed to act on. */
export interface Identity {
  userId: string;
  sessionId: string;
}

/**
 * Two tokens per device. The access token is short-lived and checked without the database. The
 * refresh token lives in a cookie that scripts cannot read, and is replaced every time it is used.
 *
 * Replacing it safely needs care: on a poor connection the browser may never receive the new token.
 * So the old one keeps working until the new one has been seen. A token older than that has no
 * honest reason to come back: it was copied, and the whole session ends.
 */
export class Sessions {
  #sessions: Database["sessions"];
  #key: Uint8Array;

  constructor(database: Database, key: Uint8Array) {
    this.#sessions = database.sessions;
    this.#key = key;
  }

  async accessToken({ userId, sessionId }: Identity): Promise<string> {
    return new SignJWT({ sid: sessionId }).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setAudience("nawl").setExpirationTime(`${ACCESS_SECONDS}s`).sign(this.#key);
  }

  async verify(accessToken: string): Promise<Identity | null> {
    try {
      const { payload } = await jwtVerify(accessToken, this.#key, { algorithms: ["HS256"], audience: "nawl" });
      return typeof payload.sub === "string" && typeof payload.sid === "string" ? { userId: payload.sub, sessionId: payload.sid } : null;
    } catch {
      return null;
    }
  }

  async start(userId: string, device: string): Promise<{ identity: Identity; refreshToken: string }> {
    const refreshToken = randomToken();
    const now = new Date();
    const session: Session = { _id: randomUUID(), userId, current: sha256(refreshToken), previous: null, retired: [], device, createdAt: now, lastSeenAt: now, expiresAt: inDays(REFRESH_DAYS) };
    await this.#sessions.insertOne(session);
    return { identity: { userId, sessionId: session._id }, refreshToken };
  }

  async refresh(presented: string): Promise<{ identity: Identity; refreshToken: string } | null> {
    const seen = sha256(presented);
    const refreshToken = randomToken();
    const fresh = { current: sha256(refreshToken), lastSeenAt: new Date(), expiresAt: inDays(REFRESH_DAYS) };
    const retire = (field: "$previous" | "$current") => ({ $slice: [{ $setUnion: ["$retired", { $cond: [field, [field], []] }] }, -RETIRED_KEPT] });
    const valid = { expiresAt: { $gt: new Date() } };

    const session =
      (await this.#sessions.findOneAndUpdate({ current: seen, ...valid }, [{ $set: { ...fresh, previous: "$current", retired: retire("$previous") } }], { returnDocument: "after" })) ??
      // The answer that carried the newer token was lost, so that one is retired unused.
      (await this.#sessions.findOneAndUpdate({ previous: seen, ...valid }, [{ $set: { ...fresh, retired: retire("$current") } }], { returnDocument: "after" }));
    if (session) return { identity: { userId: session.userId, sessionId: session._id }, refreshToken };

    await this.#sessions.deleteOne({ retired: seen });
    return null;
  }

  async endByToken(refreshToken: string): Promise<Session | null> {
    const seen = sha256(refreshToken);
    return this.#sessions.findOneAndDelete({ $or: [{ current: seen }, { previous: seen }] });
  }

  async end(userId: string, sessionId: string): Promise<boolean> {
    return (await this.#sessions.deleteOne({ _id: sessionId, userId })).deletedCount === 1;
  }

  async endAll(userId: string, except?: string): Promise<string[]> {
    const filter = { userId, ...(except ? { _id: { $ne: except } } : {}) };
    const ended = await this.#sessions.find(filter, { projection: { _id: 1 } }).toArray();
    await this.#sessions.deleteMany({ _id: { $in: ended.map((session) => session._id) } });
    return ended.map((session) => session._id);
  }

  list(userId: string): Promise<Session[]> {
    return this.#sessions.find({ userId, expiresAt: { $gt: new Date() } }).sort({ lastSeenAt: -1 }).toArray();
  }
}

/** "Firefox on Windows". Enough to recognise your own devices in a list. */
export function deviceName(userAgent = ""): string {
  const find = (pairs: [RegExp, string][]) => pairs.find(([pattern]) => pattern.test(userAgent))?.[1];
  const browser = find([[/Edg\//, "Edge"], [/OPR\//, "Opera"], [/SamsungBrowser/, "Samsung Internet"], [/Firefox\/|FxiOS/, "Firefox"], [/Chrome\/|CriOS/, "Chrome"], [/Safari\//, "Safari"]]);
  const system = find([[/iPhone/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"], [/Windows/, "Windows"], [/Mac OS X/, "macOS"], [/Linux/, "Linux"]]);
  return [browser, system].filter(Boolean).join(" · ") || "Unknown";
}
