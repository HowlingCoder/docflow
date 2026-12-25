# DocFlow

DocFlow simulates an invoice intake on Azure Serverless, built to learn the platform and to demonstrate its capabilities. An uploaded invoice is stored, gets a placeholder thumbnail and, if the amount is 5,000 or more, waits for a human approval before the next steps. Distributing approved invoices to an ERP mock is planned.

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
    H -->|"amount < 5000"| J[("Table: status")]
    H -->|"amount >= 5000"| I

    subgraph S["only for high amounts"]
        I{"approval or timeout"}
        K["POST /approval"] -. "raiseEvent" .-> I
    end

    I --> J
```

## 2. Architecture decisions

- **Instance ID = `invoiceId`:** The orchestration instance uses the invoice id as its id, so an invoice is never processed twice in parallel, e.g. when Event Grid delivers an event more than once. The approve endpoint can also address the waiting instance by that id, without looking up a new one first.
- **Table Storage instead of Cosmos DB:** The status data needs neither complex queries nor relations between objects, only lookups by key and a list. Table Storage is cheap and lives in the storage account that is already there.
- **Waiting costs (almost) nothing:** While an orchestration waits for an approval or a timer, it is not running. Its state is persisted in storage and loaded again when the event or timer arrives, so a 24-hour wait causes hardly any cost.
- **Managed identity instead of keys:** The function app gets its own identity from Azure and receives access to the storage account through role assignments. There are no keys or connection strings in code or configuration that could leak or need rotating.
- **A queue for the thumbnail (demo choice):** The thumbnail job is a separate path using a Storage Queue, to show output bindings and queue triggers. In a real system the same blob event would start the thumbnail creation as well.
