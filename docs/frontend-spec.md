# DocFlow frontend: spec

One screen that shows what happens to an invoice on Azure. You start a scenario with a button and watch the invoice travel along a line of stations. No logs, no metrics. Access needs a code, there are no user accounts.

## 1. Scope

**In:** one page, an access code, five scenario buttons, the line map, a popover with approve and reject, dark mode, deployment.

**Out:** real file upload, routing, replay or offline mode, log or trace views, usage numbers, automated tests beyond type check and lint.

## 2. Stack

- Svelte 5 (runes) with Vite and TypeScript in strict mode. No SvelteKit.
- Tailwind CSS 4 through `@tailwindcss/vite`. No component library.
- No state or fetch library. `fetch` and one store module are enough.
- Lives in `web/`, next to `api/` and `infra/`.

```
web/src/
  App.svelte              layout, small-screen notice
  lib/api.ts              the four HTTP calls, nothing else
  lib/access.svelte.ts    access code: read from link, check, keep, clear
  lib/run.svelte.ts       run state, polling, playback, session storage
  lib/scenarios.ts        scenarios, texts
  lib/map.ts              station positions, routes, step-to-station table
  components/AccessForm.svelte, Sidebar.svelte, LineMap.svelte, StepPopover.svelte, ThemeSwitch.svelte,
             InvoiceHistory.svelte, ColdStartHint.svelte
```

## 3. API contract

Base URL from `VITE_API_BASE_URL`, for example `https://func-docflow-dev.azurewebsites.net/api`.

| Call | Purpose | Success |
|---|---|---|
| `GET /access` | check the access code | 204 |
| `POST /invoices/{invoiceId}` | start one invoice | 202 |
| `GET /invoices/{invoiceId}/steps` | read progress | 200 |
| `POST /invoices/{invoiceId}/approval` with `{"approved": true}` or `false` | decide | 202 |

Every call sends the access code in the `x-functions-key` header. A missing or wrong code gets a 401.

The frontend creates the id and sends a tiny generated placeholder as the body (`%PDF-1.4 DocFlow demo`, type `application/pdf`). The id prefix selects the scenario in the API. The rest is `crypto.randomUUID()`, so every run is new.

```json
{
  "invoiceId": "high-6f1c...",
  "finished": false,
  "approvalDeadline": "2026-12-25T19:42:00Z",
  "steps": [{ "step": "uploaded", "at": "2026-12-25T19:40:01Z" }]
}
```

- `approvalDeadline` is `null` unless the invoice is waiting.
- `erpAttempt` carries `attempt` (1 to 10) and is updated in place.
- `finished` is true after `booked`, `invalid`, `rejected`, `timedOut` or `parked`, and only once `thumbnailCreated` is there too.
- A 404 right after the start is normal. Treat it as "no steps yet".
- A 409 on approval means the decision came too late. Keep polling, the steps tell the outcome.

## 4. Scenarios

| Button | Id prefix | Map label | Ends with |
|---|---|---|---|
| Small invoice, €250 | `low-` | €250 | `booked` |
| Large invoice, €7,500 | `high-` | €7,500 | `booked`, `rejected` or `timedOut` |
| Incomplete invoice | `broken-` | € ? | `invalid` |
| ERP is down, €480 | `erpfail-` | €480 | `parked` |
| Send all four | all of the above | | all four finished |

"Send all four" starts large, small, incomplete, ERP down, about 1.9 seconds apart. Each one is a separate invoice with its own id and its own polling.

## 5. Screen

Sidebar on the left (about 340 px), map on the right.

**Sidebar, top to bottom:** name "DocFlow", what the current scenario is about (heading and one or two sentences), the five buttons, one hint line, and at the bottom a note about the playback above the theme switch: "The pauses between stations are added so you can follow along. Azure is faster: after a reload you see where each invoice really is."

**Access**
- No route. One state decides what the sidebar shows: the access form or the scenarios.
- Without a valid code the sidebar holds "DocFlow", one sentence, a field "Access code" and a button "Open demo". The map stays visible but dimmed and cannot be used.
- An invitation link carries the code after the hash: `https://<site>/#code=<code>`. That part is never sent to the server. Read it once, check it, then remove it from the address bar with `history.replaceState`.
- `GET /access` checks the code, whether it came from the link, the form or storage. While checking, a spinner replaces the form. The cold start hint applies here too.
- A valid code is kept in `sessionStorage`, so a reload stays signed in and closing the tab signs out.
- A 401 on any call clears the code, ends the run and shows the form with "This code does not work."
- The code never appears in the repo, the build or the logs.

**Buttons**
- While a run is active, no new scenario can be started.
- Each button shows the current phase of its invoice as a small label. "Send all four" shows "2 of 4 done".
- During "Send all four", clicking one of the four selects that invoice and the popover follows it. A second click deselects it. Nothing is selected at the start.
- Labels stay after the run until the next one starts.

**Map**
- Fixed drawing area of 1044 x 720 px, positions in section 6. SVG for the lines, HTML for stations, labels and invoices.
- Invoices are small labels that slide between stations in 0.6 seconds. Several at one station stack upwards.
- The thumbnail job is a small dot that travels from Upload along the side line, running in parallel. Each invoice has its own dot.
- Hovering an invoice, or focusing it with the keyboard, lists the stations it has been shown at, each with the real time since the upload. Repeated ERP tries appear once. The popover is hidden meanwhile.

**Popover**
- During "Send all four" without a selection it only opens by itself for an invoice that waits for approval, and shows "Approved" after the decision.
- Sits at the station of the invoice it follows: above stations on the main line, below approval, parked and the thumbnail stations.
- Shows which invoice it is, what happens now, and why.
- At approval it also holds Approve, Reject and the time left, counted down from `approvalDeadline`.
- Clicking a station shows that station's text instead. It goes back to the invoice when the invoice moves on, or when the station is clicked again.
- Clicking the approval station while an invoice waits keeps Approve and Reject available.

**First visit:** empty map, no popover. The sidebar reads: "An invoice arrives and travels through Azure. Pick a scenario and watch which service does what."

**Below 1024 px width:** only a short notice, "DocFlow is best viewed on a larger screen."

## 6. Stations and steps

| Station | Position | Label below the name | API step |
|---|---|---|---|
| Upload | 40, 320 | HTTP | `uploaded` |
| Save PDF | 160, 320 | Blob Storage | `announced` |
| Report new file | 280, 320 | Event Grid | `announced` |
| Read data | 400, 320 | Durable step | `extracted` |
| Check data | 550, 320 | Durable step | `validated`, `invalid` |
| Wait for approval | 690, 430 | from €5,000 | `awaitingApproval`, `approved`, `rejected`, `timedOut` |
| Hand over | 830, 320 | Service Bus | `published` |
| Book in ERP | 930, 320 | Topic trigger | `erpAttempt`, `booked` |
| Parked | 930, 430 | Dead-letter queue | `parked` |
| Queue job | 160, 430 | Storage Queue | `thumbnailQueued` |
| Create thumbnail | 280, 430 | Queue trigger | `thumbnailCreated` |

Bends: approval loop at 660, 430 and 720, 430. Side line at 40, 430.

`announced` covers two stations: the event only exists because the PDF was saved.

## 7. Playback

The backend is often faster than anyone can read, so the map plays the real steps with a brake.

1. Poll each unfinished invoice once per second.
2. Put new steps into a queue per invoice, ordered by `at`.
3. Move to the next station only after the current one was visible for at least 1.5 seconds.
4. If a step implies earlier stations that were not shown, pass through them in route order.
5. Never move ahead of the API. No invented steps.
6. A run is over when every invoice is `finished` and its queue is empty. Only then unlock the buttons.
7. ERP attempts update the label at the station ("Try 4 of 10") without moving it. Every attempt a poll has returned is visible for about 0.5 seconds. Attempts no poll has seen are not made up.

## 8. Reload

Keep the run in `sessionStorage`: scenario, invoice ids, selected invoice. After a reload, fetch the steps, place each invoice directly at its latest station and continue. Remove the entry when a new run starts.

## 9. When something goes wrong

- **Cold start:** no answer to the access check or the start call after 3 seconds: show "Azure is waking up the function. This can take a few seconds." Hide it with the first answer.
- **Stuck run:** no new step for 60 seconds: stop polling, unlock the buttons, show "This run did not finish. You can start a new one." Waiting for approval does not count.
- **Limit reached:** a 429 on start shows "Too many runs right now. Please try again later." and ends the run.
- Nothing else. No error page, no retry button.

## 10. Colours

Status colours have one meaning each and are used for nothing else.

| Role | Light | Dark |
|---|---|---|
| Page, sidebar | white, `slate-50` | `slate-950`, `slate-900` |
| Text, secondary text | `slate-900`, `slate-600` | `slate-100`, `slate-400` |
| Main line | `sky-700` | `sky-400` |
| Approval loop (yellow while waiting) | `sky-300` | `sky-800` |
| Side lines | `slate-300` | `slate-700` |
| Invoice on its way | `slate-900`, white text | `slate-100`, dark text |
| Waiting | `amber-400`, dark text | same |
| Booked | `emerald-700`, white text | `emerald-400`, dark text |
| Stopped | white, `red-700` text and border | `slate-950`, `red-400` text and border |

- Font: Barlow, served from the app itself, not from Google.
- Dark mode follows the system until the switch is used. The choice is stored in `localStorage`.

## 11. Accessibility

- Real buttons everywhere, with a visible focus ring.
- The popover text is announced politely (`aria-live="polite"`).
- Text contrast of at least 4.5:1 in both themes.
- With reduced motion, invoices jump instead of sliding.

## 12. Local development

There is no Event Grid emulator, so the dev server sends the event itself.

- `VITE_API_BASE_URL` is `/api` locally. Vite proxies it to `http://localhost:7071`.
- A small Vite plugin, active in `serve` only, waits for a successful `POST /api/invoices/{id}` and then posts to `http://localhost:7071/runtime/webhooks/eventgrid?functionName=onBlobCreated` with the header `aeg-event-type: Notification`.
- The body is an array with one Event Grid event: `eventType` `Microsoft.Storage.BlobCreated`, `subject` `/blobServices/default/containers/invoices/blobs/{id}.pdf`, plus `id`, `topic`, `eventTime`, `dataVersion` and `data`.
- The local Functions host does not check keys, so any access code works locally.
- None of this code may end up in the production build.

## 13. Deployment

- `infra/modules/staticWebApp.bicep`: Static Web App on the Free plan. The Free plan cannot link an existing function app, so the browser calls the API directly and the function app needs CORS.
- The function app allows exactly the frontend's origin.
- GitHub Actions deploys `web/` on push to `main`. Sign-in to Azure uses OIDC. The deployment token is read during the run and masked, never stored as a secret.
- Set `approvalTimeoutMinutes` to 2 in Bicep.

## 14. What the API still needs

Not part of the frontend work. As of 26 December 2026 the access keys, `GET /access`, the steps endpoint and records, the €480 amount, the id and body checks, the hourly limit (100 starts, 429 above it) and the README note are in the repo. The rest of this list is still open.

- `authLevel: "function"` instead of `"anonymous"` on every HTTP function. Azure then checks the code itself, no own login code.
- `GET /access`, which only returns 204.
- A separate host key named `demo` as the access code, created after the deployment. Never hand out the default or the master key. Replacing `demo` locks everyone out.
- A README note: "Shared access code, demo only. In production this would be Entra ID."
- `GET /invoices/{invoiceId}/steps` and the step records behind it.
- €480 instead of €250 for `erpfail-`.
- Accept only the four prefixes followed by a UUID. Reject bodies over 1 KB.
- Limit the number of runs per hour, answer 429 above it.
- Service Bus and the Event Grid subscription in Bicep, and storage access through managed identity. `fromConnectionString` fails on Azure because `AzureWebJobsStorage` is not set there.

## 15. Stages

Stop after each stage for review and commit.

1. **Static screen.** Project setup, access form, sidebar, map, popover with fixed example data, both themes, small-screen notice. *Done when:* it looks right in light and dark, and type check and lint pass.
2. **Start and progress.** API module, access code, dev event plugin, polling, playback, locking. *Done when:* the small and the incomplete scenario run against the local backend.
3. **Decisions and failures.** Approval, timeout, ERP retries, parked, cold start, stuck run, limit. *Done when:* the large and the ERP scenario reach every ending.
4. **All four and reload.** Parallel invoices, selection, resuming after a reload. *Done when:* a reload in the middle of "Send all four" continues correctly.
5. **Azure.** Bicep module, CORS, GitHub Actions. *Done when:* all five scenarios work on the public address with the invitation link, and a wrong code gets nowhere.

Stage 2 needs the steps and the access endpoint. Stage 5 needs all of section 14.

## 16. Texts

**Scenario**

| Scenario | Heading | Text |
|---|---|---|
| Small | Small invoice | It stays below €5,000, so nobody has to approve it. It runs straight through to the ERP. |
| Large | Large invoice | From €5,000 a person has to agree. The workflow pauses until you decide or the time is up. |
| Incomplete | Incomplete invoice | The supplier is missing. The check stops it before it reaches the ERP. |
| ERP down | ERP is down | The ERP does not answer. After 10 failed tries the message is set aside, so nothing is lost. |
| All four | Four invoices at once | They share one line but take different ways. One that waits never blocks the others. |

**Popover**

| State | What happens | Why |
|---|---|---|
| Upload | The invoice arrives. | One small function takes it and answers right away. The sender never waits for the rest. |
| Save PDF | The PDF is saved. | The file is safe before anything else happens. If a later step fails, it is still there. |
| Report new file | Event Grid reports a new file. | The upload does not need to know who reacts to it. New steps can be added without touching it. |
| Read data | The workflow reads supplier and amount. | Each step is stored, so the workflow can pick up where it left off after a crash. |
| Check data | The data is checked and the status is saved. | Invoices from €5,000 take the approval loop. Everything below goes straight on. |
| Wait for approval | The workflow sleeps until you decide. | No code runs while it waits, so waiting costs almost nothing. Other invoices just pass by. |
| Approved | Approved. The workflow wakes up. | Your decision was the event it was waiting for. |
| Hand over | The invoice is handed over as a message. | If the ERP is busy or offline, the message waits instead of getting lost. |
| Book in ERP | The ERP picks up the invoice and books it. | It works at its own pace. The workflow does not wait for it. |
| ERP retry | The ERP does not answer. Service Bus tries again. | One failed attempt should not cost you an invoice. |
| Queue job | A thumbnail job waits in a queue. | It runs side by side with the invoice, so a slow thumbnail never holds it up. |
| Create thumbnail | A second function creates the thumbnail. | It starts only when there is a job, and does not run otherwise. |
| Booked | Done. The invoice is booked. | Each service did one job, and none of them had to know the whole process. |
| Invalid | Stopped. The supplier is missing. | Bad data is caught before it reaches the ERP. |
| Rejected | Stopped. You rejected the invoice. | Your click woke the workflow up. It saved the decision and finished. |
| Timed out | Stopped. Nobody decided in time. | A timer ran alongside, so no invoice waits forever. |
| Parked | Parked. It was not booked, but it is not lost. | After 10 tries it is set aside, so it does not block the others. |

**Phase labels:** Next up, Received, Saved, Reported, Reading, Checking, Waiting, Approved, Handed over, Booking, Try n of 10, Booked, Invalid, Rejected, Too late, Parked.
