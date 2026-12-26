<script lang="ts">
  import { MAP_HEIGHT, MAP_WIDTH, type Station } from '../lib/map'
  import { sendDecision, type Approval } from '../lib/run.svelte'
  import { popoverTexts, type TextId } from '../lib/scenarios'

  interface Props {
    station: Station
    text: TextId
    title: string
    /** Set while an invoice waits at this station: shows the decision buttons. */
    approval?: Approval
    /** Invoices stacked at the station, so the popover stays above them. */
    stacked: number
  }

  let { station, text, title, approval, stacked }: Props = $props()

  const WIDTH = 300
  const left = $derived(Math.min(Math.max(station.x - WIDTH / 2, 8), MAP_WIDTH - WIDTH - 8))
  const above = $derived(station.popover === 'above')
</script>

<div
  class="absolute rounded-lg border border-slate-300 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900"
  style:width="{WIDTH}px"
  style:left="{left}px"
  style:top={above ? null : `${station.y + 78}px`}
  style:bottom={above ? `${MAP_HEIGHT - station.y + 24 + Math.max(stacked, 1) * 28}px` : null}
>
  <p class="text-sm text-slate-600 dark:text-slate-400">{title}</p>
  <p class="mt-1 font-semibold">{popoverTexts[text].what}</p>
  <p class="mt-1 text-sm text-slate-600 dark:text-slate-400">{popoverTexts[text].why}</p>

  {#if approval}
    <div class="mt-3 flex items-center gap-2">
      <button
        disabled={approval.closed}
        onclick={() => sendDecision(approval.invoiceId, true)}
        class="disabled:opacity-50 rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
        type="button">Approve</button
      >
      <button
        disabled={approval.closed}
        onclick={() => sendDecision(approval.invoiceId, false)}
        class="rounded-md border border-slate-400 px-3 py-1.5 font-semibold disabled:opacity-50 dark:border-slate-600"
        type="button"
      >
        Reject
      </button>
      {#if approval.timeLeft}
        <!-- Not announced every second. -->
        <span class="ml-auto text-sm text-slate-600 dark:text-slate-400" aria-live="off">{approval.timeLeft} left</span>
      {/if}
    </div>
  {/if}
</div>
