# DocFlow

DocFlow simulates an invoice intake on Azure Serverless, built to learn the platform and to demonstrate its capabilities. An uploaded invoice is stored, gets a placeholder thumbnail and, if the amount is 5,000 or more, waits for a human approval. Valid and approved invoices are published to Service Bus, where an ERP mock books them. A small web page shows each invoice on its way.

Shared access code, demo only. In production this would be Entra ID.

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
    T -. "after 10 failed tries" .-> Q[["Dead-letter queue"]] --> R["erpDeadLetter"]
```

Invoice ids starting with `erpfail-` make the mock fail, to show retries and dead-lettering.

### Progress and frontend

Each function records its step in Table Storage. The page in `web/` (Svelte) polls `GET /invoices/{id}/steps` and plays the steps on a line map. The pauses between stations are added so a person can follow. The specification is in [docs/frontend-spec.md](docs/frontend-spec.md).

| Endpoint | Purpose |
|---|---|
| `GET /access` | check the access code |
| `POST /invoices/{id}` | upload, limited to 100 per hour |
| `GET /invoices/{id}/steps` | read progress |
| `POST /invoices/{id}/approval` | approve or reject |

## 2. Architecture decisions

- **Instance ID = `invoiceId`:** The orchestration instance uses the invoice id as its id, so an invoice is never processed twice in parallel, e.g. when Event Grid delivers an event more than once. The approve endpoint can also address the waiting instance by that id, without looking up a new one first.
- **Table Storage instead of Cosmos DB:** The status data needs neither complex queries nor relations between objects, only lookups by key and a list. Table Storage is cheap and lives in the storage account that is already there.
- **Waiting costs (almost) nothing:** While an orchestration waits for an approval or a timer, it is not running. Its state is persisted in storage and loaded again when the event or timer arrives, so a 24-hour wait causes hardly any cost.
- **Managed identity instead of keys:** The function app gets its own identity from Azure and receives access to the storage account through role assignments. There are no keys or connection strings in code or configuration that could leak or need rotating.
- **A queue for the thumbnail (demo choice):** The thumbnail job is a separate path using a Storage Queue, to show output bindings and queue triggers. In a real system the same blob event would start the thumbnail creation as well.

## 3. Run locally

Needs Node 22, Docker and Azure Functions Core Tools, plus an `api/local.settings.json` (not in the repo).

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

## 4. What is missing

- Service Bus and the Event Grid subscription in Bicep, so the full flow does not run on Azure yet.
- Hosting for the frontend (Static Web App, CORS) and a deployment pipeline.
- A separate `demo` host key as the access code.
- Automated tests.
