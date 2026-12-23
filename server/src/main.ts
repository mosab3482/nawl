import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { createServices } from "./services.ts";

try {
  const config = readConfig();
  const services = await createServices(config);
  const server = createApp(services).listen(config.PORT, () => console.log(`Nawl is running at ${config.PUBLIC_URL}`));

  const stop = () => {
    // Live connections never end by themselves. Close them first, then wait for the other requests.
    services.hub.close();
    server.close(() => void services.close().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
