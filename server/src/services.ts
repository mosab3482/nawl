import { deriveKey, Passwords, randomToken } from "./auth/crypto.ts";
import { Sessions } from "./auth/sessions.ts";
import { Tickets } from "./auth/tickets.ts";
import type { Config } from "./config.ts";
import { connect, type Database } from "./db.ts";
import { createMailer, type Mailer } from "./mail/mailer.ts";
import { Hub } from "./sync/hub.ts";
import { Log } from "./sync/log.ts";

export interface Services {
  config: Config;
  database: Database;
  passwords: Passwords;
  sessions: Sessions;
  tickets: Tickets;
  mailer: Mailer;
  hub: Hub;
  log: Log;
  /** Whether requests are counted and limited. Only tests turn this off. */
  limited: boolean;
  close(): Promise<void>;
}

/** Outside production APP_SECRET may be missing. The first start then makes a random one: there is no default that could be guessed. */
async function loadSecret({ db }: Database, configured: string | undefined): Promise<string> {
  if (configured) return configured;
  const secrets = db.collection<{ _id: string; value: string }>("secrets");
  const stored = await secrets.findOneAndUpdate({ _id: "app" }, { $setOnInsert: { value: randomToken(48) } }, { upsert: true, returnDocument: "after" });
  return stored!.value;
}

export async function createServices(config: Config, overrides: { mailer?: Mailer; limited?: boolean } = {}): Promise<Services> {
  const database = await connect(config.MONGO_URL);
  const secret = await loadSecret(database, config.APP_SECRET);
  const hub = new Hub();
  return {
    config,
    database,
    passwords: new Passwords(config.PASSWORD_COST),
    sessions: new Sessions(database, deriveKey(secret, "access tokens")),
    tickets: new Tickets(database, deriveKey(secret, "email codes")),
    mailer: overrides.mailer ?? createMailer(config),
    hub,
    log: new Log(database, hub),
    limited: overrides.limited ?? true,
    close: async () => {
      hub.close();
      await database.client.close();
    },
  };
}
