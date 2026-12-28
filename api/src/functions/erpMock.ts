import { app, InvocationContext } from "@azure/functions";
import { InvoiceData } from "../types";
import { recordStep } from "../steps";

app.serviceBusTopic("erpMock", {
  connection: "SERVICE_BUS_CONNECTION",
  topicName: "invoice-approved",
  subscriptionName: "erp",
  handler: async (message: unknown, context: InvocationContext) => {
    const data = message as InvoiceData;

    // written before a possible throw, so every try is visible
    await recordStep(data.invoiceId, "erpAttempt", {
      attempt: Number(context.triggerMetadata?.deliveryCount),
    });

    if (data.invoiceId.startsWith("erpfail")) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      throw new Error(`ERP unavailable for invoice ${data.invoiceId}`);
    }

    context.log(
      `ERP received invoice ${data.invoiceId}, amount ${data.amount}`,
    );
    await recordStep(data.invoiceId, "booked");
  },
});

app.serviceBusTopic("erpDeadLetter", {
  connection: "SERVICE_BUS_CONNECTION",
  topicName: "invoice-approved",
  subscriptionName: "erp/$deadletterqueue",
  handler: async (message: unknown, context: InvocationContext) => {
    const data = message as InvoiceData;
    context.warn(`Dead letter: invoice ${data.invoiceId}`);
    await recordStep(data.invoiceId, "parked");
  },
});

// second subscriber on the same topic: gets its own copy, records no step
app.serviceBusTopic("accountingMock", {
  connection: "SERVICE_BUS_CONNECTION",
  topicName: "invoice-approved",
  subscriptionName: "accounting",
  handler: async (message: unknown, context: InvocationContext) => {
    const data = message as InvoiceData;
    context.log(
      `Accounting received invoice ${data.invoiceId}, amount ${data.amount}`,
    );
  },
});
