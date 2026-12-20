import {
  app,
  HttpRequest,
  HttpResponseInit,
  InvocationContext,
} from "@azure/functions";
import * as df from "durable-functions";
import { InvoiceApprovalEvent } from "../types";

export async function approveInvoice(
  request: HttpRequest,
  context: InvocationContext,
): Promise<HttpResponseInit> {
  const client = df.getClient(context);
  const instanceId = request.params.invoiceId;

  const body = (await request.json().catch(() => undefined)) as
    | Partial<InvoiceApprovalEvent>
    | undefined;
  if (typeof body?.approved !== "boolean") {
    return {
      status: 400,
      jsonBody: { message: "Body must be JSON with boolean 'approved'" },
    };
  }
  const approvalEvent: InvoiceApprovalEvent = {
    approved: body.approved,
    reason: body.reason,
  };

  // getStatus throws a 404 error for unknown instance ids
  const status = await client.getStatus(instanceId).catch((err: Error) => {
    if (err.message.includes("404")) return undefined;
    throw err;
  });
  if (!status?.runtimeStatus) {
    return { status: 404, jsonBody: { message: "Invoice not found" } };
  }
  if (status.runtimeStatus !== df.OrchestrationRuntimeStatus.Running) {
    return {
      status: 409,
      jsonBody: { message: "Invoice is not awaiting a decision anymore" },
    };
  }

  await client.raiseEvent(instanceId, "InvoiceApproval", approvalEvent);
  return { status: 202, jsonBody: { invoiceId: instanceId } };
}

app.http("approveInvoice", {
  methods: ["POST"],
  route: "invoices/{invoiceId}/approval",
  authLevel: "anonymous",
  handler: approveInvoice,
  extraInputs: [df.input.durableClient()],
});
