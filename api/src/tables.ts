import { TableClient } from "@azure/data-tables";
import { DefaultAzureCredential } from "@azure/identity";

// Locally: Azurite connection string. In Azure: managed identity, no key.
export function createTableClient(tableName: string): TableClient {
  const connectionString = process.env.AzureWebJobsStorage;
  if (connectionString) {
    return TableClient.fromConnectionString(connectionString, tableName, {
      allowInsecureConnection: true, // needed for Azurite over http
    });
  }

  const account = process.env.AzureWebJobsStorage__accountName;
  return new TableClient(
    `https://${account}.table.core.windows.net`,
    tableName,
    new DefaultAzureCredential(),
  );
}
