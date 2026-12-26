// The four HTTP calls, nothing else.
const BASE = import.meta.env.VITE_API_BASE_URL ?? '/api'

export type StepName =
  | 'uploaded'
  | 'thumbnailQueued'
  | 'thumbnailCreated'
  | 'announced'
  | 'extracted'
  | 'validated'
  | 'invalid'
  | 'awaitingApproval'
  | 'approved'
  | 'rejected'
  | 'timedOut'
  | 'published'
  | 'erpAttempt'
  | 'booked'
  | 'parked'

export interface Step {
  step: StepName
  at: string
  attempt?: number
}

export interface Progress {
  invoiceId: string
  finished: boolean
  approvalDeadline: string | null
  steps: Step[]
}

function call(path: string, code: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${BASE}${path}`, { ...init, headers: { ...init.headers, 'x-functions-key': code } })
}

export function checkAccess(code: string): Promise<Response> {
  return call('/access', code)
}

export function startInvoice(invoiceId: string, code: string): Promise<Response> {
  return call(`/invoices/${invoiceId}`, code, {
    method: 'POST',
    headers: { 'content-type': 'application/pdf' },
    body: '%PDF-1.4 DocFlow demo',
  })
}

export function getSteps(invoiceId: string, code: string): Promise<Response> {
  return call(`/invoices/${invoiceId}/steps`, code)
}

export function decide(invoiceId: string, approved: boolean, code: string): Promise<Response> {
  return call(`/invoices/${invoiceId}/approval`, code, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ approved }),
  })
}
