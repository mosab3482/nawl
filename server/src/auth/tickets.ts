import type { Database, Ticket } from "../db.ts";
import { Problem } from "../errors.ts";
import { codeHash, randomCode, randomToken } from "./crypto.ts";

const MINUTES = 10;
const MAX_ATTEMPTS = 5;
const MAX_PER_HOUR = 5;

type NewTicket = Pick<Ticket, "purpose" | "email" | "language" | "passwordHash">;

/**
 * A code by email, tied to the browser that asked for it by a ticket.
 *
 * The ticket matters. If someone else starts a registration with your address, a second code arrives
 * in your inbox, but it does not fit your ticket, so you cannot confirm their password by mistake.
 */
export class Tickets {
  #tickets: Database["tickets"];
  #key: Uint8Array;

  constructor(database: Database, key: Uint8Array) {
    this.#tickets = database.tickets;
    this.#key = key;
  }

  /** An id that belongs to nothing. Answering with it does not reveal whether an address is known. */
  decoy(): string {
    return randomToken(18);
  }

  /** Null when this address has had enough mail for now. */
  async issue(input: NewTicket): Promise<{ ticket: string; code: string } | null> {
    const recent = await this.#tickets.countDocuments({ email: input.email, createdAt: { $gt: new Date(Date.now() - 3_600_000) } });
    if (recent >= MAX_PER_HOUR) return null;
    const ticket = randomToken(18);
    const code = randomCode();
    const createdAt = new Date();
    // Kept for an hour so that the limit above can count it. The code itself stops working earlier.
    const expiresAt = new Date(createdAt.getTime() + 3_600_000);
    await this.#tickets.insertOne({ _id: ticket, ...input, codeHash: codeHash(this.#key, ticket, code), attempts: 0, createdAt, expiresAt });
    return { ticket, code };
  }

  async redeem(purpose: Ticket["purpose"], id: string, code: string): Promise<Ticket> {
    // The attempt is counted before the code is compared, so guesses sent at the same moment all count.
    const ticket = await this.#tickets.findOneAndUpdate(
      { _id: id, purpose, attempts: { $lt: MAX_ATTEMPTS }, createdAt: { $gt: new Date(Date.now() - MINUTES * 60_000) } },
      { $inc: { attempts: 1 } },
    );
    if (ticket) {
      // The hash is part of the filter: of two requests with the right code, one succeeds.
      const used = await this.#tickets.updateOne(
        { _id: id, codeHash: codeHash(this.#key, id, code) },
        { $set: { attempts: MAX_ATTEMPTS, codeHash: "" }, $unset: { passwordHash: "" } },
      );
      if (used.modifiedCount === 1) return ticket;
    }
    throw new Problem(400, "wrong_code", "The code is wrong or has expired. After five wrong attempts you need a new one.");
  }
}
