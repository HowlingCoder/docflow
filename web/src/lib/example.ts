// Fixed example data for stage 1. Replaced by the real run state in stage 2.
import type { StationId } from './map'
import type { ChoiceId, ScenarioId, TextId } from './scenarios'

export type Tone = 'moving' | 'waiting' | 'booked' | 'stopped'

export interface Invoice {
  scenario: ScenarioId
  station: StationId
  text: TextId
  phase: string
  tone: Tone
}

export interface Snapshot {
  invoices: Invoice[]
  selected: ScenarioId
  thumbnail: 'queue' | 'thumbnail'
  timeLeft: string
}

const small: Invoice = { scenario: 'low', station: 'handover', text: 'handover', phase: 'Handed over', tone: 'moving' }
const large: Invoice = { scenario: 'high', station: 'approval', text: 'approval', phase: 'Waiting', tone: 'waiting' }
const broken: Invoice = { scenario: 'broken', station: 'check', text: 'invalid', phase: 'Invalid', tone: 'stopped' }
const erpDown: Invoice = { scenario: 'erpfail', station: 'book', text: 'erpRetry', phase: 'Try 4 of 10', tone: 'moving' }

function snapshot(invoices: Invoice[], thumbnail: Snapshot['thumbnail'] = 'thumbnail'): Snapshot {
  return { invoices, selected: invoices[0].scenario, thumbnail, timeLeft: '1:42' }
}

export const examples: Record<ChoiceId, Snapshot> = {
  low: snapshot([small]),
  high: snapshot([large]),
  broken: snapshot([broken]),
  erpfail: snapshot([erpDown]),
  all: snapshot(
    [
      large,
      { ...small, station: 'book', text: 'booked', phase: 'Booked', tone: 'booked' },
      broken,
      { ...erpDown, station: 'parked', text: 'parked', phase: 'Parked', tone: 'stopped' },
    ],
    'queue',
  ),
}
