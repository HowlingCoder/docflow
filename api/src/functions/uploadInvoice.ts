import {
  app,
  HttpRequest,
  HttpResponseInit,
  InvocationContext,
  output,
} from "@azure/functions";
import { recordStep } from "../steps";
import { tryCountUpload } from "../rateLimit";

const ID_PATTERN =
  /^(low|high|broken|erpfail)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_BODY_BYTES = 1024;

const blobOut = output.storageBlob({
  path: "%INVOICE_CONTAINER%/{invoiceId}.pdf",
  connection: "AzureWebJobsStorage",
});
const queueOut = output.storageQueue({
  queueName: "%THUMBNAIL_QUEUE%",
  connection: "AzureWebJobsStorage",
});

export async function uploadInvoice(
  request: HttpRequest,
  context: InvocationContext,
): Promise<HttpResponseInit> {
  const { invoiceId } = request.params;
  if (!ID_PATTERN.test(invoiceId)) {
    return { status: 400, jsonBody: { message: "Invalid invoiceId" } };
  }

  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > MAX_BODY_BYTES) {
    return { status: 413, jsonBody: { message: "Body too large" } };
  }

  // only valid requests count against the limit
  if (!(await tryCountUpload())) {
    return { status: 429, jsonBody: { message: "Too many uploads" } };
  }

  await recordStep(invoiceId, "uploaded");
  await recordStep(invoiceId, "thumbnailQueued");

  context.extraOutputs.set(blobOut, buffer);
  context.extraOutputs.set(queueOut, { invoiceId });

  return { status: 202, jsonBody: { invoiceId } };
}

app.http("uploadInvoice", {
  methods: ["POST"],
  route: "invoices/{invoiceId}",
  authLevel: "function",
  handler: uploadInvoice,
  extraOutputs: [blobOut, queueOut],
});
