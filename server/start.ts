// Starts one of the hosted services: listens on every address and stops cleanly when it's told to.
import { createServer } from "node:http";
import type { GatewayHandler } from "@hawk2/rook";

/**
 * How long a quiet connection stays open. The default is five seconds, and the host's proxy can
 * send a request down a connection just as this end closes it.
 */
export const KEEP_ALIVE_MS = 75_000;
/** The host ends the service five seconds after asking it to stop. */
const STOP_MS = 4000;

export function hostedServer(handler: GatewayHandler) {
  const server = createServer((request, response) => void handler(request, response));
  server.keepAliveTimeout = KEEP_ALIVE_MS;
  return server;
}

/** Returns a function that stops the service as a deploy would. */
export function startHosted(handler: GatewayHandler, port: number, name: string): () => void {
  const server = hostedServer(handler);
  server.listen(port, "0.0.0.0", () => console.log(`${name} listening on port ${port}`));
  // A deploy lets requests already here finish first.
  const stop = () => {
    setTimeout(() => process.exit(0), STOP_MS).unref();
    server.close(() => process.exit(0));
    server.closeIdleConnections();
  };
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, stop);
  return stop;
}

/**
 * Tells when a service has nothing to do: no request for `idleMs`, and none still being answered.
 * The host's own health checks don't count, or nothing would ever be quiet.
 */
export function quiet(handler: GatewayHandler, idleMs: number, now = Date.now) {
  let last = now();
  let open = 0;
  return {
    handler: (async (request, response) => {
      if (request.url === "/healthz") return handler(request, response);
      open++;
      try {
        await handler(request, response);
      } finally {
        open--;
        last = now();
      }
    }) satisfies GatewayHandler as GatewayHandler,
    isQuiet: () => open === 0 && now() - last >= idleMs,
  };
}
