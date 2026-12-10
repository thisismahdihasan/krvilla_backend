import { app } from "./app";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";

const FORCE_EXIT_AFTER_MS = 10_000;

const server = app.listen(env.PORT, () => {
  console.log(`API running on port ${env.PORT} (${env.NODE_ENV})`);
});

let isShuttingDown = false;

// Stop taking new requests, let running ones finish, close the database, then exit.
// This keeps a restart from cutting a rent payment in half.
function shutDown(reason: string, exitCode: number) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`${reason}: shutting down`);

  // Safety net: if something hangs, leave anyway
  setTimeout(() => process.exit(1), FORCE_EXIT_AFTER_MS).unref();

  server.close(async () => {
    await prisma.$disconnect();
    console.log("Shutdown complete");
    process.exit(exitCode);
  });
  // Idle keep-alive connections would otherwise keep the server open
  server.closeIdleConnections();
}

process.on("SIGINT", () => shutDown("SIGINT", 0));
process.on("SIGTERM", () => shutDown("SIGTERM", 0));
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
  shutDown("unhandledRejection", 1);
});
process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", error);
  shutDown("uncaughtException", 1);
});
