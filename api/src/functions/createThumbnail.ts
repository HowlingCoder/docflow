import { app, input, InvocationContext, output } from "@azure/functions";
import { recordStep } from "../steps";

const pdfIn = input.storageBlob({
  path: "%INVOICE_CONTAINER%/{invoiceId}.pdf",
  connection: "AzureWebJobsStorage",
});

const thumbnailOut = output.storageBlob({
  path: "%THUMBNAIL_CONTAINER%/{invoiceId}.png",
  connection: "AzureWebJobsStorage",
});

export async function createThumbnail(
  queueItem: unknown,
  context: InvocationContext,
): Promise<void> {
  const pdf = context.extraInputs.get(pdfIn);
  context.log(`pdf size ${(pdf as Buffer).length}`);

  // We fake a thumbnail by writing a placeholder string to the output blob
  context.extraOutputs.set(thumbnailOut, Buffer.from("Hello"));

  const { invoiceId } = queueItem as { invoiceId: string };
  await recordStep(invoiceId, "thumbnailCreated");
}

app.storageQueue("createThumbnail", {
  queueName: "%THUMBNAIL_QUEUE%",
  connection: "AzureWebJobsStorage",
  extraInputs: [pdfIn],
  extraOutputs: [thumbnailOut],
  handler: createThumbnail,
});
