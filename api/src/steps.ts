import { odata } from "@azure/data-tables";
import { createTableClient } from "./tables";
import { StepName, StepRecord } from "./types";

const table = createTableClient("steps");

// upsert: a repeated event overwrites its row instead of failing
export async function recordStep(
  invoiceId: string,
  step: StepName,
  details: { deadline?: string; attempt?: number } = {},
): Promise<void> {
  await table.createTable(); // no-op if it already exists
  await table.upsertEntity(
    {
      partitionKey: invoiceId,
      rowKey: step,
      at: new Date().toISOString(),
      ...details,
    },
    "Merge",
  );
}

export async function listSteps(invoiceId: string): Promise<StepRecord[]> {
  await table.createTable();
  const entities = table.listEntities<Omit<StepRecord, "step">>({
    queryOptions: { filter: odata`PartitionKey eq ${invoiceId}` },
  });

  const steps: StepRecord[] = [];
  for await (const entity of entities) {
    steps.push({
      step: entity.rowKey as StepName,
      at: entity.at,
      deadline: entity.deadline,
      attempt: entity.attempt,
    });
  }
  return steps.sort((a, b) => a.at.localeCompare(b.at));
}
