import { loadEnvConfig } from "@next/env";
import { migrateCmsAnalyticsEventTypes } from "@/lib/cms-analytics-schema";
import { closeCmsDatabase, getCmsDatabase } from "@/lib/cms-db";

loadEnvConfig(process.cwd());

async function main(): Promise<void> {
  try {
    await migrateCmsAnalyticsEventTypes(getCmsDatabase());
    console.log("CMS analytics event types migrated successfully.");
  } finally {
    await closeCmsDatabase();
  }
}

main().catch((error: unknown) => {
  console.error("CMS analytics migration failed.", error);
  process.exitCode = 1;
});
