export const InvoiceStatus = {
  Uploaded: "Uploaded",
  Extracted: "Extracted",
  Validated: "Validated",
  Invalid: "Invalid",
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

export interface InvoiceData {
  amount: number;
  invoiceId: string;
  supplier: string;
}

export interface InvoiceValidationResult {
  valid: boolean;
  needsApproval: boolean;
  reasons: string[];
}