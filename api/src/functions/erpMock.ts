import { app, InvocationContext } from "@azure/functions";
import { InvoiceData } from "../types";

app.serviceBusTopic("erpMock", {
  connection: "SERVICE_BUS_CONNECTION",
  topicName: "invoice-approved",
  subscriptionName: "erp",
  handler: async (message: unknown, context: InvocationContext) => {
    const data = message as InvoiceData;

    if (data.invoiceId.startsWith("erpfail")) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      throw new Error(`ERP unavailable for invoice ${data.invoiceId}`);
    }

    context.log(
      `ERP received invoice ${data.invoiceId}, amount ${data.amount}`,
    );
  },
});

app.serviceBusTopic("erpDeadLetter", {
  connection: "SERVICE_BUS_CONNECTION",
  topicName: "invoice-approved",
  subscriptionName: "erp/$deadletterqueue",
  handler: async (message: unknown, context: InvocationContext) => {
    const data = message as InvoiceData;
    context.warn(`Dead letter: invoice ${data.invoiceId}`);
  },
});
