import { beforeAll } from "vitest";

import { prisma } from "@/lib/db";

if (!process.env.DATABASE_URL?.includes("-test")) {
  throw new Error(
    "Dangerous test configuration: DATABASE_URL does not look like a dedicated test database.",
  );
}

beforeAll(async () => {
  // Fail fast with a clear message if the test database is unreachable.
  await prisma.$queryRaw`SELECT 1`;
});
