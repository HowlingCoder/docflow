import { RestError } from "@azure/data-tables";
import { createTableClient } from "./tables";

const table = createTableClient("limits");
const MAX_WRITE_ATTEMPTS = 10;

// Counts uploads per clock hour. The ETag check keeps parallel
// instances from overwriting each other's count.
export async function tryCountUpload(bucket = "uploads"): Promise<boolean> {
  const limit = Number(process.env.UPLOAD_LIMIT_PER_HOUR ?? 100);
  const hour = new Date().toISOString().slice(0, 13); // e.g. 2026-12-26T10
  const key = { partitionKey: bucket, rowKey: hour };
  await table.createTable();

  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
    try {
      const current = await table.getEntity<{ count: number }>(bucket, hour);
      if (current.count >= limit) return false;
      await table.updateEntity(
        { ...key, count: current.count + 1 },
        "Replace",
        { etag: current.etag },
      );
      return true;
    } catch (error) {
      const status = (error as RestError).statusCode;
      if (status === 404) {
        // first upload of this hour
        try {
          await table.createEntity({ ...key, count: 1 });
          return true;
        } catch (createError) {
          if ((createError as RestError).statusCode !== 409) throw createError;
        }
      } else if (status !== 412) {
        throw error;
      }
      // someone else wrote first: read again
    }
  }
  return false; // under heavy contention, rather reject than overshoot
}
