import type { StepName } from './api'

export const MAP_WIDTH = 1044
export const MAP_HEIGHT = 720

export type StationId =
  | 'upload'
  | 'save'
  | 'report'
  | 'read'
  | 'check'
  | 'approval'
  | 'handover'
  | 'book'
  | 'parked'
  | 'queue'
  | 'thumbnail'

/** The way of an invoice. Approval and parked are only visited when a step says so. */
export const route: StationId[] = [
  'upload',
  'save',
  'report',
  'read',
  'check',
  'approval',
  'handover',
  'book',
  'parked',
]
export const optionalStations: StationId[] = ['approval', 'parked']

/** Stations an API step stands for. The thumbnail steps run on the side line. */
export const stepStations: Record<StepName, StationId[]> = {
  uploaded: ['upload'],
  announced: ['save', 'report'], // the event only exists because the PDF was saved
  extracted: ['read'],
  validated: ['check'],
  invalid: ['check'],
  awaitingApproval: ['approval'],
  approved: ['approval'],
  rejected: ['approval'],
  timedOut: ['approval'],
  published: ['handover'],
  erpAttempt: ['book'],
  booked: ['book'],
  parked: ['parked'],
  thumbnailQueued: ['queue'],
  thumbnailCreated: ['thumbnail'],
}

export interface Station {
  id: StationId
  name: string
  label: string
  x: number
  y: number
  /** Where the name sits. Moved aside where a line runs below the station. */
  align: 'left' | 'center' | 'right'
  popover: 'above' | 'below'
}

export const stations: Station[] = [
  { id: 'upload', name: 'Upload', label: 'HTTP', x: 40, y: 320, align: 'left', popover: 'above' },
  { id: 'save', name: 'Save PDF', label: 'Blob Storage', x: 160, y: 320, align: 'center', popover: 'above' },
  { id: 'report', name: 'Report new file', label: 'Event Grid', x: 280, y: 320, align: 'center', popover: 'above' },
  { id: 'read', name: 'Read data', label: 'Durable step', x: 400, y: 320, align: 'center', popover: 'above' },
  { id: 'check', name: 'Check data', label: 'Durable step', x: 550, y: 320, align: 'right', popover: 'above' },
  { id: 'approval', name: 'Wait for approval', label: 'from €5,000', x: 690, y: 430, align: 'center', popover: 'below' },
  { id: 'handover', name: 'Hand over', label: 'Service Bus', x: 830, y: 320, align: 'left', popover: 'above' },
  { id: 'book', name: 'Book in ERP', label: 'Topic trigger', x: 930, y: 320, align: 'left', popover: 'above' },
  { id: 'parked', name: 'Parked', label: 'Dead-letter queue', x: 930, y: 430, align: 'center', popover: 'below' },
  { id: 'queue', name: 'Queue job', label: 'Storage Queue', x: 160, y: 430, align: 'center', popover: 'below' },
  { id: 'thumbnail', name: 'Create thumbnail', label: 'Queue trigger', x: 280, y: 430, align: 'center', popover: 'below' },
]

export function station(id: StationId): Station {
  return stations.find((s) => s.id === id)!
}

/** SVG paths of the lines. */
export const lines = {
  main: 'M40 320 H930',
  approval: 'M550 320 L660 430 H720 L830 320',
  parked: 'M930 320 V430',
  thumbnail: 'M40 320 V430 H280',
}
