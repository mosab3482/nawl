import { createHash, createHmac, hkdfSync, randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

/** The cost is a power of two, and part of every hash, so it can be raised later without breaking old ones. */
function derive(password: string, salt: Buffer, cost: number): Promise<Buffer> {
  const options: ScryptOptions = { N: 2 ** cost, r: 8, p: 3, maxmem: 2 ** cost * 2048 };
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, 32, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

const format = (cost: number, salt: Buffer, key: Buffer) => `scrypt.${cost}.${salt.toString("base64url")}.${key.toString("base64url")}`;

export class Passwords {
  #cost: number;
  #decoy: string;

  constructor(cost: number) {
    this.#cost = cost;
    this.#decoy = format(cost, randomBytes(16), randomBytes(32));
  }

  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    return format(this.#cost, salt, await derive(password, salt, this.#cost));
  }

  /** Takes the same time whether or not the account exists. */
  async check(password: string, stored: string | undefined): Promise<boolean> {
    const [, cost, salt = "", key = ""] = (stored ?? this.#decoy).split(".");
    const matches = timingSafeEqual(await derive(password, Buffer.from(salt, "base64url"), Number(cost)), Buffer.from(key, "base64url"));
    return matches && stored !== undefined;
  }
}

export const randomToken = (bytes = 32): string => randomBytes(bytes).toString("base64url");
export const sha256 = (text: string): string => createHash("sha256").update(text).digest("base64url");
export const randomCode = (): string => String(randomInt(1_000_000)).padStart(6, "0");

/** One secret, a separate key for each use. */
export const deriveKey = (secret: string, use: string): Uint8Array => new Uint8Array(hkdfSync("sha256", secret, "", use, 32));

/** Six digits are easy to guess from a plain hash. With a key, a copy of the database is not enough. */
export function codeHash(key: Uint8Array, ticket: string, code: string): string {
  return createHmac("sha256", key).update(`${ticket}:${code}`).digest("base64url");
}
