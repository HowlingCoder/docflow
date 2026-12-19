import {
  app,
  HttpRequest,
  HttpResponseInit,
  InvocationContext,
  output,
} from "@azure/functions";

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
  context.log(`Http function processed request for url "${request.url}"`);

  const buffer = await request.arrayBuffer();

  context.extraOutputs.set(blobOut, buffer);
  context.extraOutputs.set(queueOut, { invoiceId: request.params.invoiceId });

  return {
    status: 202,
    jsonBody: { invoiceId: request.params.invoiceId },
  };
}

app.http("uploadInvoice", {
  methods: ["POST"],
  route: "invoices/{invoiceId}",
  authLevel: "anonymous",
  handler: uploadInvoice,
  extraOutputs: [blobOut, queueOut],
});
