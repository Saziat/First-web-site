// Startup file for hosting panels (cPanel / Passenger / Plesk ...). Works whether this folder is treated
// as CommonJS or as an ES module. The server itself is the bundled server.cjs.
import("./server.cjs").catch((e) => {
  console.error("Failed to start:", e);
  process.exit(1);
});
