import { spawnSync } from "node:child_process";

if (process.env.VERCEL_ENV === "production") {
  const { error, status } = spawnSync(
    process.execPath,
    [process.env.npm_execpath, "run", "db:migrate:status"],
    { stdio: "inherit" }
  );

  if (error || status !== 0) {
    if (error) console.error(error.message);
    console.error(
      "Vercel production build stopped because Prisma could not verify the database migrations. " +
        "Check the Production DATABASE_URL and apply pending migrations with npm run db:migrate:deploy before deploying."
    );
    process.exitCode = 1;
  }
}
