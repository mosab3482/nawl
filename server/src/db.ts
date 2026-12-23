import { MongoClient, type Collection, type Db } from "mongodb";
import type { Entity, Op } from "../../shared/merge.ts";

export interface User {
  _id: string;
  email: string;
  passwordHash: string;
  language: "ar" | "en";
  createdAt: Date;
  /** SHA-256 of the secret in the calendar address. */
  calendarHash?: string;
}

export interface Session {
  _id: string;
  userId: string;
  /** SHA-256 of the refresh token that was handed out last. */
  current: string;
  /** The one before it. It still works until `current` is used: the answer may have been lost. */
  previous: string | null;
  /** Older ones. Seeing one of these again means that someone copied it. */
  retired: string[];
  device: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
}

export interface Ticket {
  _id: string;
  purpose: "register" | "reset";
  email: string;
  codeHash: string;
  attempts: number;
  /** For a registration: what the account will be created with. */
  passwordHash?: string;
  language: "ar" | "en";
  createdAt: Date;
  expiresAt: Date;
}

export interface ApiKey {
  _id: string;
  userId: string;
  hash: string;
  name: string;
  scope: "read" | "write";
  createdAt: Date;
  lastUsedAt: Date | null;
}

/** One entry of the change log. The position is unique per workspace and has no gaps. */
export interface LogEntry {
  workspace: string;
  seq: number;
  batch: string;
  by: string;
  at: Date;
  ops: Op[];
}

export interface StoredEntity extends Entity {
  workspace: string;
  /** Goes up with every write, so that two writers cannot overwrite each other. */
  rev: number;
}

export interface Workspace {
  _id: string;
  /** The last log position that is included in the stored entities. */
  applied: number;
}

export interface Database {
  client: MongoClient;
  db: Db;
  users: Collection<User>;
  sessions: Collection<Session>;
  tickets: Collection<Ticket>;
  keys: Collection<ApiKey>;
  log: Collection<LogEntry>;
  entities: Collection<StoredEntity>;
  workspaces: Collection<Workspace>;
}

export async function connect(url: string): Promise<Database> {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 5_000, ignoreUndefined: true });
  await client.connect();
  const db = client.db();
  const database: Database = {
    client,
    db,
    users: db.collection("users"),
    sessions: db.collection("sessions"),
    tickets: db.collection("tickets"),
    keys: db.collection("keys"),
    log: db.collection("log"),
    entities: db.collection("entities"),
    workspaces: db.collection("workspaces"),
  };
  const expired = { expireAfterSeconds: 0 };
  await Promise.all([
    database.users.createIndexes([{ key: { email: 1 }, unique: true }, { key: { calendarHash: 1 }, unique: true, sparse: true }]),
    database.sessions.createIndexes([{ key: { userId: 1 } }, { key: { current: 1 } }, { key: { previous: 1 } }, { key: { retired: 1 } }, { key: { expiresAt: 1 }, ...expired }]),
    database.tickets.createIndexes([{ key: { email: 1, createdAt: 1 } }, { key: { expiresAt: 1 }, ...expired }]),
    database.keys.createIndexes([{ key: { hash: 1 }, unique: true }, { key: { userId: 1 } }]),
    database.log.createIndexes([{ key: { workspace: 1, seq: 1 }, unique: true }, { key: { workspace: 1, batch: 1 }, unique: true }, { key: { workspace: 1, "ops.id": 1, seq: 1 } }]),
    database.entities.createIndexes([{ key: { workspace: 1, id: 1 }, unique: true }, { key: { workspace: 1, kind: 1, "fields.createdAt": -1, id: 1 } }]),
  ]);
  return database;
}

export const isDuplicate = (error: unknown): boolean => error instanceof Error && "code" in error && error.code === 11000;
