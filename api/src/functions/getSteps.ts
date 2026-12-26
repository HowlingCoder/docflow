import {
  app,
  HttpRequest,
  HttpResponseInit,
  InvocationContext,
} from "@azure/functions";
import { listSteps } from "../steps";
import { StepName } from "../types";

const END_STEPS: StepName[] = [
  "booked",
  "invalid",
  "rejected",
  "timedOut",
  "parked",
];
const DECISION_STEPS: StepName[] = ["approved", "rejected", "timedOut"];

export async function getSteps(
  request: HttpRequest,
  context: InvocationContext,
): Promise<HttpResponseInit> {
  const { invoiceId } = request.params;
  const records = await listSteps(invoiceId);
  if (records.length === 0) {
    return { status: 404, jsonBody: { message: "Invoice not found" } };
  }

  const has = (names: StepName[]) => records.some((r) => names.includes(r.step));
  const waiting = records.find((r) => r.step === "awaitingApproval");

  return {
    status: 200,
    jsonBody: {
      invoiceId,
      // the thumbnail runs on its own path and can finish last
      finished: has(END_STEPS) && has(["thumbnailCreated"]),
      approvalDeadline: has(DECISION_STEPS) ? null : (waiting?.deadline ?? null),
      steps: records.map(({ step, at, attempt }) => ({ step, at, attempt })),
    },
  };
}

app.http("getSteps", {
  methods: ["GET"],
  route: "invoices/{invoiceId}/steps",
  authLevel: "function",
  handler: getSteps,
});
