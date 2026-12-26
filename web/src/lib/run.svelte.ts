// Run state, polling and playback.
import { access, signOut } from './access.svelte'
import { getSteps, startInvoice, type Progress, type Step } from './api'
import { optionalStations, route, stepStations, type StationId } from './map'
import type { ChoiceId, ScenarioId, TextId } from './scenarios'

const POLL_MS = 1000
const MIN_VISIBLE_MS = 1500
const TICK_MS = 100

export type Tone = 'moving' | 'waiting' | 'booked' | 'stopped'

/** What an invoice looks like at one point of its way. */
interface Frame {
  station: StationId
  text: TextId
  phase: string
  tone: Tone
  /** Set during ERP retries, shown below the station. */
  retry?: boolean
}

export interface Invoice extends Frame {
  scenario: ScenarioId
}

export interface Snapshot {
  invoices: Invoice[]
  selected: ScenarioId
  thumbnail?: 'queue' | 'thumbnail'
}

/** One invoice: what the API reported and how much of it was shown. */
interface Track {
  scenario: ScenarioId
  invoiceId: string
  steps: Step[]
  finished: boolean
  shown: number
  shownAt: number
  thumbShown: number
  thumbShownAt: number
}

export const run = $state({
  choice: null as ChoiceId | null,
  number: 0,
  active: false,
  tracks: [] as Track[],
})

const passPhases: Partial<Record<StationId, string>> = {
  upload: 'Received',
  save: 'Saved',
  report: 'Reported',
  read: 'Reading',
  check: 'Checking',
  handover: 'Handed over',
  book: 'Booking',
}

function passing(station: StationId): Frame {
  return { station, text: station, phase: passPhases[station]!, tone: 'moving' }
}

function frame(step: Step, station: StationId, scenario: ScenarioId): Frame {
  switch (step.step) {
    case 'invalid':
      return { station, text: 'invalid', phase: 'Invalid', tone: 'stopped' }
    case 'awaitingApproval':
      return { station, text: 'approval', phase: 'Waiting', tone: 'waiting' }
    case 'approved':
      return { station, text: 'approval', phase: 'Approved', tone: 'moving' }
    case 'rejected':
      return { station, text: 'rejected', phase: 'Rejected', tone: 'stopped' }
    case 'timedOut':
      return { station, text: 'timedOut', phase: 'Too late', tone: 'stopped' }
    case 'erpAttempt': {
      const attempt = step.attempt ?? 1
      if (scenario !== 'erpfail' && attempt === 1) return passing(station)
      return { station, text: 'erpRetry', phase: `Try ${attempt} of 10`, tone: 'moving', retry: true }
    }
    case 'booked':
      return { station, text: 'booked', phase: 'Booked', tone: 'booked' }
    case 'parked':
      return { station, text: 'parked', phase: 'Parked', tone: 'stopped' }
    default:
      return passing(station)
  }
}

/** All frames of an invoice in route order, including stations that a step only implies. */
function frames(track: Track): Frame[] {
  const result: Frame[] = []
  let position = -1
  for (const step of track.steps) {
    for (const station of stepStations[step.step]) {
      const next = route.indexOf(station)
      if (next < 0) continue // side line
      for (const between of route.slice(position + 1, next)) {
        if (!optionalStations.includes(between)) result.push(passing(between))
      }
      result.push(frame(step, station, track.scenario))
      position = Math.max(position, next)
    }
  }
  return result
}

function thumbnailFrames(track: Track): ('queue' | 'thumbnail')[] {
  const has = (name: Step['step']) => track.steps.some((s) => s.step === name)
  if (has('thumbnailCreated')) return ['queue', 'thumbnail']
  return has('thumbnailQueued') ? ['queue'] : []
}

export function snapshot(): Snapshot | null {
  if (!run.tracks.length) return null
  const invoices = run.tracks.flatMap((track) => {
    const current = frames(track)[track.shown]
    return current ? [{ scenario: track.scenario, ...current }] : []
  })
  const first = run.tracks[0]
  return {
    invoices,
    selected: first.scenario,
    thumbnail: thumbnailFrames(first)[first.thumbShown],
  }
}

let ticker: ReturnType<typeof setInterval> | undefined

/** Shows the next frame once the current one was visible long enough. */
function tick() {
  const now = Date.now()
  let done = true
  for (const track of run.tracks) {
    const length = frames(track).length
    if (track.shown < length - 1 && now - track.shownAt >= MIN_VISIBLE_MS) {
      track.shown += 1
      track.shownAt = now
    }
    const thumbLength = thumbnailFrames(track).length
    if (track.thumbShown < thumbLength - 1 && now - track.thumbShownAt >= MIN_VISIBLE_MS) {
      track.thumbShown += 1
      track.thumbShownAt = now
    }
    done &&= track.finished && track.shown === length - 1 && track.thumbShown === thumbLength - 1
  }
  if (done) stop()
}

function stop() {
  clearInterval(ticker)
  run.active = false
}

export function resetRun() {
  stop()
  run.choice = null
  run.tracks = []
}

function unauthorized() {
  resetRun()
  signOut()
}

async function follow(number: number, track: Track) {
  const current = () => run.number === number && run.active
  try {
    const response = await startInvoice(track.invoiceId, access.code)
    if (!current()) return
    if (response.status === 401) return unauthorized()
    if (response.status !== 202) return stop()
  } catch {
    if (current()) stop()
    return
  }

  while (current() && !track.finished) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
    if (!current()) return
    try {
      const response = await getSteps(track.invoiceId, access.code)
      if (!current()) return
      if (response.status === 401) return unauthorized()
      if (!response.ok) continue // 404 right after the start: no steps yet
      const progress: Progress = await response.json()
      track.steps = [...progress.steps].sort((a, b) => a.at.localeCompare(b.at))
      track.finished = progress.finished
    } catch {
      // A lost poll is repeated a second later.
    }
  }
}

export function startRun(scenario: ScenarioId) {
  if (run.active) return
  run.number += 1
  run.choice = scenario
  run.active = true
  run.tracks = [
    {
      scenario,
      invoiceId: `${scenario}-${crypto.randomUUID()}`,
      steps: [],
      finished: false,
      shown: -1,
      shownAt: 0,
      thumbShown: -1,
      thumbShownAt: 0,
    },
  ]
  clearInterval(ticker)
  ticker = setInterval(tick, TICK_MS)
  // The array element is the reactive proxy, the object literal above is not.
  void follow(run.number, run.tracks[0])
}
