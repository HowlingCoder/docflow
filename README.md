# DocFlow

DocFlow simulates an invoice intake on Azure Serverless, built to learn the platform and to demonstrate its capabilities. An uploaded invoice is stored, gets a placeholder thumbnail and, if the amount is 5,000 or more, waits for a human approval. Valid and approved invoices are published to Service Bus, where an ERP mock books them; a second subscriber for accounting only logs them. A small web page shows each invoice on its way.

Shared access code, demo only. In production this would be Entra ID.

![The demo with four invoices on their way, one waiting for approval](docs/screenshot.png)

## 1. How it works

### Upload

```mermaid
flowchart LR
    A["POST /invoices/{id}"] --> B[("Blob: invoices")]
    A --> C[["Queue: thumbnail-jobs"]]
```

### Thumbnail (side path)

```mermaid
flowchart LR
    C[["Queue: thumbnail-jobs"]] --> D["createThumbnail"] --> E[("Blob: thumbnails")]
```

### Workflow (Durable Functions)

The new blob raises a `BlobCreated` event (Event Grid), which starts the orchestration.

```mermaid
flowchart TD
    F["onBlobCreated"] --> G["extract"] --> H["validate"]
    H -->|"invalid"| J[("Table: status")]
    H -->|"amount < 5000"| P["publish"]
    H -->|"amount >= 5000"| I

    subgraph S["only for high amounts"]
        I{"approval or timeout"}
        K["POST /approval"] -. "raiseEvent" .-> I
    end

    I --> J
    I -->|"approved"| P
```

### Booking (Service Bus)

```mermaid
flowchart LR
    P["publish"] --> T[["Topic: invoice-approved"]] --> E["erpMock"]
    E -. "after 10 failed tries" .-> Q[["Dead-letter queue"]] --> R["erpDeadLetter"]
    T --> M["accountingMock"]
```

Each subscription (`erp`, `accounting`) gets its own copy of the message. Invoice ids starting with `erpfail-` make the ERP mock fail, to show retries and dead-lettering.

Reading the invoice and creating the thumbnail are faked: the data follows from the id prefix (`low-`, `high-`, `broken-`, `erpfail-`), and the thumbnail is a placeholder file.

### Progress and frontend

Each function records its step in Table Storage. The page in `web/` (Svelte) polls `GET /invoices/{id}/steps` and plays the steps on a line map. The pauses between stations are added so a person can follow. The specification is in [docs/frontend-spec.md](docs/frontend-spec.md).

All endpoints are under `/api`. On Azure they need a function key in the `x-functions-key` header. The demo uses a host key named `demo`, which the page can read from an invitation link (`#code=...`).

| Endpoint | Purpose |
|---|---|
| `GET /access` | check the access code |
| `POST /invoices/{id}` | upload, at most 1 KB, limited to 100 per hour |
| `GET /invoices/{id}/steps` | read progress |
| `POST /invoices/{id}/approval` | approve or reject |

## 2. Architecture decisions

- **Instance ID = `invoiceId`:** The orchestration instance uses the invoice id as its id, so a repeated delivery of the same Event Grid event does not start a second run. The approve endpoint can also address the waiting instance by that id, without looking up a new one first.
- **Table Storage instead of Cosmos DB:** The status data needs neither complex queries nor relations between objects, only lookups by key and a list. Table Storage is cheap and lives in the storage account that is already there.
- **Waiting costs (almost) nothing:** While an orchestration waits for an approval or a timer, it is not running. Its state is persisted in storage and loaded again when the event or timer arrives, so a 24-hour wait (the default; the Azure demo uses 2 minutes) causes hardly any cost.
- **Managed identity instead of keys:** The function app gets its own identity from Azure and reaches the storage account and Service Bus through role assignments, so neither needs a key. SAS keys are disabled on Service Bus. GitHub Actions signs in with OIDC, without a stored secret.
- **A queue for the thumbnail (demo choice):** The thumbnail job is a separate path using a Storage Queue, to show output bindings and queue triggers. In a real system the same blob event would start the thumbnail creation as well.

## 3. Run locally

Needs Node 22, Docker and Azure Functions Core Tools, plus an `api/local.settings.json` (not in the repo) with these values: `FUNCTIONS_WORKER_RUNTIME`, `AzureWebJobsStorage` (Azurite), `SERVICE_BUS_CONNECTION` (emulator), `INVOICE_CONTAINER`, `THUMBNAIL_CONTAINER`, `THUMBNAIL_QUEUE`, `APPROVAL_TIMEOUT_MINUTES`.

```sh
docker compose up -d
```

```sh
cd api && npm install && npm start
```

```sh
cd web && npm install && npm run dev
```

Locally any access code works. The dev server sends the Event Grid event itself, because there is no emulator for it.

## 4. Deployment

The demo runs in the resource group `rg-docflow-dev`.

- **Infrastructure, by hand:** `infra/main.bicep` creates storage, Service Bus, monitoring, the function app, the Static Web App, CORS, role assignments and the identity for GitHub.
- **Code, on push to `main`:** GitHub Actions deploys the API, then the Event Grid subscription (`infra/eventgrid.bicep`), then the frontend.
- **Once, by hand:** the `demo` host key and the GitHub variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_SUBSCRIPTION_ID`.

In the code but not deployed yet: the `steps` and `limits` tables in Bicep. The API creates them at runtime anyway.

## 5. What is missing

- Automated tests. The pipeline builds, type-checks and lints, but tests nothing.
- A `Failed` status and alerts: if a workflow step fails for good, neither the invoice status shows it nor does an alert rule of this project report it.
- The approval endpoint accepts a decision for any running workflow, also before it waits for one.
- Dead letters are only handled for `erp`, not for `accounting`.
- Real sign-in (Entra ID) instead of a shared key.
