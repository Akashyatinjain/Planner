import { lstat, unlink } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

const root = process.cwd();
const standalone = resolve(root, process.env.NEXT_DIST_DIR || ".next", "standalone");
const relativePath = relative(root, standalone);
if (!relativePath || relativePath === ".." || relativePath.startsWith(".." + sep) || isAbsolute(relativePath)) {
  throw new Error("The standalone build directory must be inside the workspace.");
}

const server = await lstat(resolve(standalone, "server.js")).catch((error) => {
  if (error.code === "ENOENT") return null;
  throw error;
});

if (server?.isFile()) {
  // Next.js copies loaded dotenv files into standalone builds. Supply runtime secrets externally.
  for (const name of [".env", ".env.production"]) {
    await unlink(resolve(standalone, name)).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}
