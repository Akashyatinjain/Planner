import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const SRC_ROOT = path.resolve(import.meta.dirname, "..", "src");

function resolveCandidateFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.js`,
    `${basePath}.mjs`,
    path.join(basePath, "index.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const resolvedUrl = resolveCandidateFile(path.join(SRC_ROOT, specifier.slice(2)));
    if (resolvedUrl) return nextResolve(resolvedUrl, context);
  }

  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    context.parentURL?.startsWith("file://") &&
    !path.extname(specifier)
  ) {
    const parentDir = path.dirname(fileURLToPath(context.parentURL));
    const resolvedUrl = resolveCandidateFile(path.resolve(parentDir, specifier));
    if (resolvedUrl) return nextResolve(resolvedUrl, context);
  }

  return nextResolve(specifier, context);
}
