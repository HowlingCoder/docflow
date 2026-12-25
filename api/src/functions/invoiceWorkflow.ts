import { app, EventGridEvent, InvocationContext, output } from "@azure/functions";
import * as df from "durable-functions";
import {
  InvoiceApprovalEvent,
  InvoiceData,
  InvoiceStatus,
  InvoiceValidationResult,
  InvoiceWorkflowInput,
} from "../types";
import { TableClient } from "@azure/data-tables";

const table = TableClient.fromConnectionString(
  process.env.AzureWebJobsStorage!,
  "invoices",
  { allowInsecureConnection: true }, // needed for Azurite over http
);

df.app.activity("extractData", {
  handler: async (invoiceId: string, context: InvocationContext) => {
    if (invoiceId.startsWith("high"))
      return {
        amount: 7500,
        invoiceId,
        supplier: "Supplier Premium",
      } as InvoiceData;
    else if (invoiceId.startsWith("broken"))
      return { amount: -1, invoiceId, supplier: "" } as InvoiceData;
    else
      return {
        amount: 250,
        invoiceId,
        supplier: "Supplier Cheap",
      } as InvoiceData;
  },
});

df.app.activity("validateInvoice", {
  handler: async (data: InvoiceData, context: InvocationContext) => {
    const { amount, invoiceId, supplier } = data;
    const result = {
      valid: true,
      needsApproval: false,
      reasons: [] as string[],
    };

    if (amount <= 0) {
      result.valid = false;
      result.reasons.push("Amount must be greater than 0");
    }

    if (amount >= 5000) {
      result.needsApproval = true;
    }

    if (!supplier) {
      result.valid = false;
      result.reasons.push("Supplier is required");
    }

    if (!invoiceId) {
      result.valid = false;
      result.reasons.push("InvoiceId is required");
    }

    return result;
  },
});

df.app.activity("saveStatus", {
  handler: async (input: { invoiceId: string; status: InvoiceStatus }) => {
    await table.createTable();
    await table.upsertEntity(
      {
        partitionKey: "invoice",
        rowKey: input.invoiceId,
        status: input.status,
        updatedAt: new Date().toISOString(),
      },
      "Merge",
    );
  },
});

const approvedTopic = output.serviceBusTopic({
  connection: "SERVICE_BUS_CONNECTION",
  topicName: "invoice-approved",
});

df.app.activity("publishApproved", {
  extraOutputs: [approvedTopic],
  handler: async (data: InvoiceData, context: InvocationContext) => {
    context.extraOutputs.set(approvedTopic, data);
  },
});

df.app.orchestration(
  "invoiceOrchestrator",
  function* (context: df.OrchestrationContext) {
    const { invoiceId, approvalTimeoutMinutes } =
      context.df.getInput<InvoiceWorkflowInput>();
    const data = yield context.df.callActivity("extractData", invoiceId);
    const result: InvoiceValidationResult = yield context.df.callActivity(
      "validateInvoice",
      data,
    );

    const needsApproval = result.valid && result.needsApproval;
    const validationStatus = !result.valid
      ? InvoiceStatus.Invalid
      : needsApproval
        ? InvoiceStatus.AwaitingApproval
        : InvoiceStatus.Validated;
    yield context.df.callActivity("saveStatus", {
      invoiceId,
      status: validationStatus,
    });

    if (needsApproval) {
      const deadline = new Date(context.df.currentUtcDateTime);
      deadline.setMinutes(deadline.getMinutes() + approvalTimeoutMinutes);

      const approvalEvent = context.df.waitForExternalEvent("InvoiceApproval");
      const timeout = context.df.createTimer(deadline);
      const winner = yield context.df.Task.any([approvalEvent, timeout]);

      let finalStatus: InvoiceStatus = InvoiceStatus.TimedOut;
      if (winner === approvalEvent) {
        timeout.cancel();
        const decision = approvalEvent.result as InvoiceApprovalEvent;
        finalStatus = decision.approved
          ? InvoiceStatus.Approved
          : InvoiceStatus.Rejected;

        if (finalStatus === InvoiceStatus.Approved) {
          yield context.df.callActivity("publishApproved", data);
        }
      }

      yield context.df.callActivity("saveStatus", {
        invoiceId,
        status: finalStatus,
      });
      return { ...result, finalStatus };
    } else if (validationStatus === InvoiceStatus.Validated) {
      yield context.df.callActivity("publishApproved", data);
      
    }

    return result;
  },
);

app.eventGrid("onBlobCreated", {
  extraInputs: [df.input.durableClient()],
  handler: async (event: EventGridEvent, context: InvocationContext) => {
    const client = df.getClient(context);

    if (!event.subject.endsWith(".pdf")) return;
    const invoiceId = event.subject.split("/").pop()?.replace(".pdf", "");
    if (!invoiceId) return;

    // getStatus throws a 404 error for unknown instance ids
    const existing = await client.getStatus(invoiceId).catch((err: Error) => {
      if (err.message.includes("404")) return undefined;
      throw err;
    });
    if (existing?.runtimeStatus) return; // already started (event delivered twice)

    await client.startNew("invoiceOrchestrator", {
      input: {
        approvalTimeoutMinutes: Number(
          process.env.APPROVAL_TIMEOUT_MINUTES ?? 1440,
        ),
        invoiceId: invoiceId,
      },
      instanceId: invoiceId,
    });
  },
});
