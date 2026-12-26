import type { StationId } from './map'

export type ScenarioId = 'low' | 'high' | 'broken' | 'erpfail'
export type ChoiceId = ScenarioId | 'all'

export interface Scenario {
  id: ChoiceId
  button: string
  heading: string
  text: string
}

export const scenarios: Scenario[] = [
  {
    id: 'low',
    button: 'Small invoice, €250',
    heading: 'Small invoice',
    text: 'It stays below €5,000, so nobody has to approve it. It runs straight through to the ERP.',
  },
  {
    id: 'high',
    button: 'Large invoice, €7,500',
    heading: 'Large invoice',
    text: 'From €5,000 a person has to agree. The workflow pauses until you decide or the time is up.',
  },
  {
    id: 'broken',
    button: 'Incomplete invoice',
    heading: 'Incomplete invoice',
    text: 'The supplier is missing. The check stops it before it reaches the ERP.',
  },
  {
    id: 'erpfail',
    button: 'ERP is down, €480',
    heading: 'ERP is down',
    text: 'The ERP does not answer. After 10 failed tries the message is set aside, so nothing is lost.',
  },
  {
    id: 'all',
    button: 'Send all four',
    heading: 'Four invoices at once',
    text: 'They share one line but take different ways. One that waits never blocks the others.',
  },
]

export const invoiceNames: Record<ScenarioId, { name: string; amount: string }> = {
  low: { name: 'Small invoice', amount: '€250' },
  high: { name: 'Large invoice', amount: '€7,500' },
  broken: { name: 'Incomplete invoice', amount: '€ ?' },
  erpfail: { name: 'ERP is down', amount: '€480' },
}

export type TextId = StationId | 'erpRetry' | 'approved' | 'booked' | 'invalid' | 'rejected' | 'timedOut'

export const popoverTexts: Record<TextId, { what: string; why: string }> = {
  upload: {
    what: 'The invoice arrives.',
    why: 'One small function takes it and answers right away. The sender never waits for the rest.',
  },
  save: {
    what: 'The PDF is saved.',
    why: 'The file is safe before anything else happens. If a later step fails, it is still there.',
  },
  report: {
    what: 'Event Grid reports a new file.',
    why: 'The upload does not need to know who reacts to it. New steps can be added without touching it.',
  },
  read: {
    what: 'The workflow reads supplier and amount.',
    why: 'Each step is stored, so the workflow can pick up where it left off after a crash.',
  },
  check: {
    what: 'The data is checked and the status is saved.',
    why: 'Invoices from €5,000 take the approval loop. Everything below goes straight on.',
  },
  approval: {
    what: 'The workflow sleeps until you decide.',
    why: 'No code runs while it waits, so waiting costs almost nothing. Other invoices just pass by.',
  },
  approved: {
    what: 'Approved. The workflow wakes up.',
    why: 'Your decision was the event it was waiting for.',
  },
  handover: {
    what: 'The invoice is handed over as a message.',
    why: 'If the ERP is busy or offline, the message waits instead of getting lost.',
  },
  book: {
    what: 'The ERP picks up the invoice and books it.',
    why: 'It works at its own pace. The workflow does not wait for it.',
  },
  erpRetry: {
    what: 'The ERP does not answer. Service Bus tries again.',
    why: 'One failed attempt should not cost you an invoice.',
  },
  queue: {
    what: 'A thumbnail job waits in a queue.',
    why: 'It runs side by side with the invoice, so a slow thumbnail never holds it up.',
  },
  thumbnail: {
    what: 'A second function creates the thumbnail.',
    why: 'It starts only when there is a job, and does not run otherwise.',
  },
  booked: {
    what: 'Done. The invoice is booked.',
    why: 'Each service did one job, and none of them had to know the whole process.',
  },
  invalid: {
    what: 'Stopped. The supplier is missing.',
    why: 'Bad data is caught before it reaches the ERP.',
  },
  rejected: {
    what: 'Stopped. You rejected the invoice.',
    why: 'Your click woke the workflow up. It saved the decision and finished.',
  },
  timedOut: {
    what: 'Stopped. Nobody decided in time.',
    why: 'A timer ran alongside, so no invoice waits forever.',
  },
  parked: {
    what: 'Parked. It was not booked, but it is not lost.',
    why: 'After 10 tries it is set aside, so it does not block the others.',
  },
}
