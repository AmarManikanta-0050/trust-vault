import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { validateStartupConfig } from "./config/environment.js";
import { createApp } from "./app.js";

async function startServer() {
  const config = validateStartupConfig();
  await connectDatabase(config.mongoUri);

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`TrustVault server listening on port ${config.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startServer().catch((err) => {
  console.error("Failed to start TrustVault server:", err.message);
  process.exit(1);
});
