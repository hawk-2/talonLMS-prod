// Starts one of the hosted services: listens on every address and stops cleanly when it's told to.
import { createServer } from "node:http";
import type { GatewayHandler } from "@hawk2/rook";

/**
 * How long a quiet connection stays open. The host's proxy keeps its own for about a minute, so a
 * shorter time here could close one just as the proxy sends a request down it.
 */
export const KEEP_ALIVE_MS = 75_000;
/** The host ends the service five seconds after asking it to stop. */
const STOP_MS = 4000;

export function hostedServer(handler: GatewayHandler) {
  const server = createServer((request, response) => void handler(request, response));
  server.keepAliveTimeout = KEEP_ALIVE_MS;
  return server;
}

export function startHosted(handler: GatewayHandler, port: number, name: string): void {
  const server = hostedServer(handler);
  server.listen(port, "0.0.0.0", () => console.log(`${name} listening on port ${port}`));
  // A deploy lets requests already here finish first.
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => {
      setTimeout(() => process.exit(0), STOP_MS).unref();
      server.close(() => process.exit(0));
      server.closeIdleConnections();
    });
}
