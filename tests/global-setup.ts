import "dotenv/config";
import { execSync } from "node:child_process";

export async function setup() {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;

  if (!testDatabaseUrl) {
    throw new Error("TEST_DATABASE_URL is not set.");
  }

  if (!testDatabaseUrl.includes("-test")) {
    throw new Error(
      "Refusing to run tests: TEST_DATABASE_URL must point at a dedicated test database.",
    );
  }

  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  });
}
