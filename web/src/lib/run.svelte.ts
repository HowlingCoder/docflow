// Run state, polling and playback.
import { access, signOut } from './access.svelte'
import { decide, getSteps, startInvoice, type Progress, type Step } from './api'
import { withColdStartHint } from './coldStart.svelte'
import { optionalStations, route, stepStations, type StationId } from './map'
import type { ChoiceId, ScenarioId, TextId } from './scenarios'

const POLL_MS = 1000
const MIN_VISIBLE_MS = 1500
const RETRY_VISIBLE_MS = 500
const STUCK_MS = 60_000
const TICK_MS = 100

const STUCK = 'This run did not finish. You can start a new one.'
const LIMIT = 'Too many runs right now. Please try again later.'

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

export interface Approval {
  invoiceId: string
  timeLeft?: string
  /** A decision is on its way or the API already has one. */
  closed: boolean
}

export interface Snapshot {
  approval?: Approval
  invoices: Invoice[]
  selected: ScenarioId
  thumbnail?: 'queue' | 'thumbnail'
}

/** One invoice: what the API reported and how much of it was shown. */
interface Track {
  scenario: ScenarioId
  invoiceId: string
  steps: Step[]
  /** ERP attempt numbers as the polls saw them. The API only keeps the latest one. */
  attempts: number[]
  deadline: string | null
  decided: boolean
  lastNewsAt: number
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
  notice: '',
  now: Date.now(),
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

function frame(step: Step, station: StationId, scenario: ScenarioId, attempt: number): Frame {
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
    case 'erpAttempt':
      if (scenario !== 'erpfail' && attempt === 1) return passing(station)
      return { station, text: 'erpRetry', phase: `Try ${attempt} of 10`, tone: 'moving', retry: true }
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
      // One frame for every observed ERP attempt, one for every other step.
      const attempts = step.step === 'erpAttempt' ? track.attempts : [1]
      for (const attempt of attempts) result.push(frame(step, station, track.scenario, attempt))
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
  const waiting = run.tracks.find((t) => frames(t)[t.shown]?.tone === 'waiting')
  return {
    approval: waiting && {
      invoiceId: waiting.invoiceId,
      timeLeft: waiting.deadline ? timeLeft(waiting.deadline) : undefined,
      closed: waiting.decided || !waiting.deadline,
    },
    invoices,
    selected: first.scenario,
    thumbnail: thumbnailFrames(first)[first.thumbShown],
  }
}

function timeLeft(deadline: string): string {
  const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - run.now) / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${minutes}:${pad(seconds % 60)}`
}

let ticker: ReturnType<typeof setInterval> | undefined

/** Shows the next frame once the current one was visible long enough. */
function tick() {
  const now = Date.now()
  run.now = now
  let done = true
  for (const track of run.tracks) {
    // Waiting for a person does not count as stuck.
    if (track.deadline && now < Date.parse(track.deadline)) track.lastNewsAt = now
    if (!track.finished && now - track.lastNewsAt >= STUCK_MS) {
      run.notice = STUCK
      return stop()
    }
    const all = frames(track)
    const length = all.length
    const hold = all[track.shown]?.retry ? RETRY_VISIBLE_MS : MIN_VISIBLE_MS
    if (track.shown < length - 1 && now - track.shownAt >= hold) {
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
  run.notice = ''
}

/** Ends a run that never got going. */
function abort(notice = '') {
  stop()
  run.tracks = []
  run.notice = notice
}

function unauthorized() {
  resetRun()
  signOut()
}

/** Takes over what a poll returned. */
function update(track: Track, progress: Progress) {
  const steps = [...progress.steps].sort((a, b) => a.at.localeCompare(b.at))
  const attempt = steps.find((s) => s.step === 'erpAttempt')?.attempt
  const newAttempt = attempt !== undefined && attempt !== track.attempts.at(-1)
  if (newAttempt) track.attempts.push(attempt)
  if (newAttempt || steps.length > track.steps.length) track.lastNewsAt = Date.now()
  track.steps = steps
  track.deadline = progress.approvalDeadline
  track.finished = progress.finished
}

export async function sendDecision(invoiceId: string, approved: boolean) {
  const number = run.number
  const track = run.tracks.find((t) => t.invoiceId === invoiceId)
  if (!track || track.decided) return
  track.decided = true
  try {
    const response = await decide(invoiceId, approved, access.code)
    if (run.number !== number) return
    if (response.status === 401) return unauthorized()
    // 409: too late, the steps tell the outcome. Anything else can be clicked again.
    if (response.status !== 202 && response.status !== 409) track.decided = false
  } catch {
    track.decided = false
  }
}

async function follow(number: number, track: Track) {
  const current = () => run.number === number && run.active
  try {
    const response = await withColdStartHint(startInvoice(track.invoiceId, access.code))
    if (!current()) return
    if (response.status === 401) return unauthorized()
    if (response.status === 429) return abort(LIMIT)
    if (response.status !== 202) return abort()
  } catch {
    if (current()) abort()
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
      if (!current()) return
      update(track, progress)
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
  run.notice = ''
  run.tracks = [
    {
      scenario,
      invoiceId: `${scenario}-${crypto.randomUUID()}`,
      steps: [],
      attempts: [],
      deadline: null,
      decided: false,
      lastNewsAt: Date.now(),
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
