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
const STAGGER_MS = 1900
const KEY = 'docflow.run'
const ALL_FOUR: ScenarioId[] = ['high', 'low', 'broken', 'erpfail']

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
  /** When the API recorded the step behind this frame. */
  at: string
}

export interface PastStep {
  station: StationId
  /** Only where the station name does not say enough. */
  note?: string
  /** Real time since the upload, without the pauses of the playback. */
  after: string
}

export interface Invoice extends Frame {
  scenario: ScenarioId
  history: PastStep[]
}

export type ThumbnailAt = 'upload' | 'queue' | 'thumbnail'

export interface Approval {
  invoiceId: string
  timeLeft?: string
  /** A decision is on its way or the API already has one. */
  closed: boolean
}

export interface Snapshot {
  approval?: Approval
  invoices: Invoice[]
  selected: ScenarioId | null
  /** Invoices whose way was shown to the end. */
  done: number
  total: number
  thumbnails: { scenario: ScenarioId; station: ThumbnailAt }[]
}

/** One invoice: what the API reported and how much of it was shown. */
interface Track {
  scenario: ScenarioId
  invoiceId: string
  /** The start call went out. */
  sent: boolean
  /** After a reload the first answer is shown at once, without playback. */
  catchUp: boolean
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
  selected: null as ScenarioId | null,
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

function passing(station: StationId, at: string): Frame {
  return { station, text: station, phase: passPhases[station]!, tone: 'moving', at }
}

function frame(step: Step, station: StationId, scenario: ScenarioId, attempt: number): Frame {
  const { at } = step
  switch (step.step) {
    case 'invalid':
      return { station, text: 'invalid', phase: 'Invalid', tone: 'stopped', at }
    case 'awaitingApproval':
      return { station, text: 'approval', phase: 'Waiting', tone: 'waiting', at }
    case 'approved':
      return { station, text: 'approved', phase: 'Approved', tone: 'moving', at }
    case 'rejected':
      return { station, text: 'rejected', phase: 'Rejected', tone: 'stopped', at }
    case 'timedOut':
      return { station, text: 'timedOut', phase: 'Too late', tone: 'stopped', at }
    case 'erpAttempt':
      if (scenario !== 'erpfail' && attempt === 1) return passing(station, at)
      return { station, text: 'erpRetry', phase: `Try ${attempt} of 10`, tone: 'moving', retry: true, at }
    case 'booked':
      return { station, text: 'booked', phase: 'Booked', tone: 'booked', at }
    case 'parked':
      return { station, text: 'parked', phase: 'Parked', tone: 'stopped', at }
    default:
      return passing(station, at)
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
        if (!optionalStations.includes(between)) result.push(passing(between, step.at))
      }
      // One frame for every observed ERP attempt, one for every other step.
      const attempts = step.step === 'erpAttempt' ? track.attempts : [1]
      for (const attempt of attempts) result.push(frame(step, station, track.scenario, attempt))
      position = Math.max(position, next)
    }
  }
  return result
}

function thumbnailFrames(track: Track): ThumbnailAt[] {
  const has = (name: Step['step']) => track.steps.some((s) => s.step === name)
  if (has('thumbnailCreated')) return ['upload', 'queue', 'thumbnail']
  return has('thumbnailQueued') ? ['upload', 'queue'] : []
}

/** The stations an invoice has been shown at, with the last ERP attempt only. */
function history(track: Track, all: Frame[]): PastStep[] {
  const start = Date.parse(track.steps[0]?.at ?? '')
  const shown = all.slice(0, track.shown + 1)
  return shown
    .filter((f, i) => !(f.retry && shown[i + 1]?.retry))
    .map((f) => ({
      station: f.station,
      note: f.tone !== 'moving' || f.retry || f.text === 'approved' ? f.phase : undefined,
      after: `+${((Date.parse(f.at) - start) / 1000).toFixed(1)} s`,
    }))
}

export function snapshot(): Snapshot | null {
  if (!run.tracks.length) return null
  const invoices = run.tracks.flatMap((track) => {
    const all = frames(track)
    const current = all[track.shown]
    return current ? [{ scenario: track.scenario, ...current, history: history(track, all) }] : []
  })
  const waiting = run.tracks.find((t) => frames(t)[t.shown]?.tone === 'waiting')
  return {
    approval: waiting && {
      invoiceId: waiting.invoiceId,
      timeLeft: waiting.deadline ? timeLeft(waiting.deadline) : undefined,
      closed: waiting.decided || !waiting.deadline,
    },
    invoices,
    selected: run.selected,
    done: run.tracks.filter(isDone).length,
    total: run.tracks.length,
    thumbnails: run.tracks.flatMap((track) => {
      const station = thumbnailFrames(track)[track.thumbShown]
      return station ? [{ scenario: track.scenario, station }] : []
    }),
  }
}

function timeLeft(deadline: string): string {
  const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - run.now) / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${minutes}:${pad(seconds % 60)}`
}

function isDone(track: Track): boolean {
  return (
    track.finished &&
    track.shown === frames(track).length - 1 &&
    track.thumbShown === thumbnailFrames(track).length - 1
  )
}

interface Saved {
  choice: ChoiceId
  selected: ScenarioId | null
  tracks: Pick<Track, 'scenario' | 'invoiceId' | 'sent'>[]
}

function save() {
  const saved: Saved = {
    choice: run.choice!,
    selected: run.selected,
    tracks: run.tracks.map(({ scenario, invoiceId, sent }) => ({ scenario, invoiceId, sent })),
  }
  sessionStorage.setItem(KEY, JSON.stringify(saved))
}

let ticker: ReturnType<typeof setInterval> | undefined

/** Shows the next frame once the current one was visible long enough. */
function tick() {
  const now = Date.now()
  run.now = now
  for (const track of run.tracks) {
    // Waiting for a person does not count as stuck.
    if (track.deadline && now < Date.parse(track.deadline)) track.lastNewsAt = now
  }
  // Stuck only if none of the unfinished invoices has moved or is waiting.
  const open = run.tracks.filter((t) => !t.finished)
  if (open.length && open.every((t) => now - t.lastNewsAt >= STUCK_MS)) {
    run.notice = STUCK
    return stop()
  }

  for (const track of run.tracks) {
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
  }
  if (run.tracks.every(isDone)) stop()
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
  sessionStorage.removeItem(KEY)
}

/** Ends a run that never got going. */
function abort(notice = '') {
  stop()
  run.tracks = []
  run.notice = notice
  sessionStorage.removeItem(KEY)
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
  if (track.catchUp) {
    track.catchUp = false
    track.shown = frames(track).length - 1
    track.thumbShown = thumbnailFrames(track).length - 1
    track.shownAt = track.thumbShownAt = Date.now()
  }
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Starts one invoice, unless that already happened, and polls it until it is finished. */
async function follow(number: number, track: Track, delay: number) {
  const current = () => run.number === number && run.active

  if (!track.sent) {
    await sleep(delay)
    if (!current()) return
    track.sent = true
    track.lastNewsAt = Date.now()
    save()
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
  }

  while (current() && !track.finished) {
    // A restored invoice asks right away, once.
    if (!track.catchUp) await sleep(POLL_MS)
    if (!current()) return
    try {
      const response = await getSteps(track.invoiceId, access.code)
      if (!current()) return
      if (response.status === 401) return unauthorized()
      if (response.ok) {
        const progress: Progress = await response.json()
        if (!current()) return
        update(track, progress)
        continue
      }
      // 404 right after the start: no steps yet.
    } catch {
      // A lost poll is repeated a second later.
    }
    if (track.catchUp) await sleep(POLL_MS)
  }
}

function newTrack(scenario: ScenarioId, invoiceId: string, sent: boolean): Track {
  return {
    scenario,
    invoiceId,
    sent,
    catchUp: sent,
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
  }
}

function begin(choice: ChoiceId, selected: ScenarioId | null, tracks: Track[]) {
  run.number += 1
  run.choice = choice
  run.selected = selected
  run.active = true
  run.notice = ''
  run.tracks = tracks
  clearInterval(ticker)
  ticker = setInterval(tick, TICK_MS)
  save()
  // The array elements are the reactive proxies, the objects passed in are not.
  let unsent = 0
  for (const track of run.tracks) void follow(run.number, track, track.sent ? 0 : unsent++ * STAGGER_MS)
}

export function startRun(choice: ChoiceId) {
  if (run.active) return
  const scenarios = choice === 'all' ? ALL_FOUR : [choice]
  const tracks = scenarios.map((s) => newTrack(s, `${s}-${crypto.randomUUID()}`, false))
  // With four invoices nothing is followed until one is picked.
  begin(choice, choice === 'all' ? null : choice, tracks)
}

export function selectInvoice(scenario: ScenarioId) {
  run.selected = run.selected === scenario ? null : scenario
  save()
}

/** Continues the run that was going on before a reload. */
export function restoreRun() {
  const stored = sessionStorage.getItem(KEY)
  if (!stored || run.tracks.length) return
  const saved: Saved = JSON.parse(stored)
  const tracks = saved.tracks.map((t) => newTrack(t.scenario, t.invoiceId, t.sent))
  begin(saved.choice, saved.selected, tracks)
}
