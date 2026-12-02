import "dotenv/config";
import app from "./src/app.js";
import config from "./src/configs/config.db.js";
import { connectDatabase } from "./src/dbs/init.mongodb.js";

try {
  await connectDatabase();
} catch (error) {
  console.error(`MongoDB initialization failed: ${error.message}`);
  process.exit(1);
}

// Start server
const PORT = config.app.port;
const server = app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server running on port ${PORT}`);
});

let shuttingDown = false;
process.on("SIGINT", () => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("Close server");
  server.close();
  process.exit(0);
});
