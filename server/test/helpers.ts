import { after } from "node:test";
import { openServer, type TestServer } from "./server.ts";

export * from "./server.ts";

/** A server for one test file, closed when the file is done. */
export async function startServer(options: { limited?: boolean } = {}): Promise<TestServer> {
  const server = await openServer(options);
  after(server.close);
  return server;
}
