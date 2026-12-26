import { app } from "@azure/functions";

app.http("access", {
  methods: ["GET"],
  route: "access",
  authLevel: "function",
  handler: async () => ({ status: 204 }),
});