import type { Response } from "express";

interface Listener {
  sessionId: string;
  response: Response;
}

/** Tells open tabs that something changed. They then fetch it: no content travels through here. */
export class Hub {
  #workspaces = new Map<string, Set<Listener>>();
  #heartbeat = setInterval(() => this.#each((listener) => listener.response.write(": still here\n\n")), 25_000).unref();

  #each(action: (listener: Listener) => void): void {
    for (const listeners of this.#workspaces.values()) for (const listener of listeners) action(listener);
  }

  open(workspace: string, listener: Listener): void {
    const listeners = this.#workspaces.get(workspace) ?? new Set();
    this.#workspaces.set(workspace, listeners.add(listener));
    listener.response.on("close", () => {
      listeners.delete(listener);
      if (listeners.size === 0 && this.#workspaces.get(workspace) === listeners) this.#workspaces.delete(workspace);
    });
  }

  announce(workspace: string, seq: number): void {
    for (const { response } of this.#workspaces.get(workspace) ?? []) response.write(`event: changed\ndata: ${seq}\n\n`);
  }

  /** Ends the live connections of sessions that were signed out from another device. */
  signOut(workspace: string, sessionIds: string[]): void {
    for (const { sessionId, response } of this.#workspaces.get(workspace) ?? []) {
      if (sessionIds.includes(sessionId)) response.end("event: signed-out\ndata: \n\n");
    }
  }

  close(): void {
    clearInterval(this.#heartbeat);
    this.#each((listener) => listener.response.end());
  }
}
