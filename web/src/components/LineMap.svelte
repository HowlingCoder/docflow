<script lang="ts">
  import type { Invoice, Snapshot, ThumbnailAt, Tone } from '../lib/run.svelte'
  import { lines, MAP_HEIGHT, MAP_WIDTH, station, stations, type StationId } from '../lib/map'
  import { invoiceNames } from '../lib/scenarios'
  import InvoiceHistory from './InvoiceHistory.svelte'
  import StepPopover from './StepPopover.svelte'

  const MAX_SCALE = 1.4

  let { snapshot }: { snapshot: Snapshot | null } = $props()

  let width = $state(MAP_WIDTH)
  let windowHeight = $state(MAP_HEIGHT)
  // Grows on large screens, limited so that the map still fits the window height.
  const maxScale = $derived(Math.min(MAX_SCALE, Math.max(1, windowHeight / MAP_HEIGHT)))
  const scale = $derived(Math.min(maxScale, width / MAP_WIDTH))

  const invoices = $derived(snapshot?.invoices ?? [])
  const selected = $derived(invoices.find((i) => i.scenario === snapshot?.selected))
  const waiting = $derived(invoices.find((i) => i.tone === 'waiting'))
  // Without a picked invoice only the decision opens a popover by itself.
  const focus = $derived(selected ?? waiting ?? invoices.find((i) => i.text === 'approved'))

  // A clicked station stays until the invoice moves on, another one is selected or it is clicked again.
  let picked = $state<{ id: StationId; invoice: string } | null>(null)
  const followed = $derived(`${focus?.scenario} ${focus?.station}`)
  const pickedId = $derived(picked && picked.invoice === followed ? picked.id : null)

  function pick(id: StationId) {
    picked = pickedId === id ? null : { id, invoice: followed }
  }

  const popover = $derived.by(() => {
    const id = pickedId ?? focus?.station
    if (!id) return null
    const approval = id === 'approval' && waiting !== undefined
    const invoice: Invoice | undefined = pickedId ? (approval ? waiting : undefined) : focus
    return {
      station: station(id),
      text: invoice?.text ?? id,
      title: invoice
        ? `${invoiceNames[invoice.scenario].name} · ${invoiceNames[invoice.scenario].amount}`
        : station(id).name,
      approval: approval ? snapshot?.approval : undefined,
      stacked: invoices.filter((i) => i.station === id).length,
    }
  })

  const retry = $derived(invoices.find((i) => i.retry && i.station === 'book')?.phase)

  /** The invoice under the pointer or keyboard focus, shows its past steps. */
  let hovered = $state<string | null>(null)
  const past = $derived(invoices.findIndex((i) => i.scenario === hovered))

  const sideLine: Record<ThumbnailAt, number> = { upload: 0, queue: 230, thumbnail: 350 }

  /** Position in the stack of invoices waiting at the same station. */
  function level(index: number): number {
    return invoices.slice(0, index).filter((i) => i.station === invoices[index].station).length
  }

  const tones: Record<Tone, string> = {
    moving: 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900',
    waiting: 'border-amber-400 bg-amber-400 text-slate-900',
    booked: 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-slate-950',
    stopped: 'border-red-700 bg-white text-red-700 dark:border-red-400 dark:bg-slate-950 dark:text-red-400',
  }

  const labelAlign = {
    left: 'left-7 text-left',
    center: 'left-1/2 -translate-x-1/2 text-center',
    right: 'right-6 text-right',
  }
</script>

<svelte:window bind:innerHeight={windowHeight} />

<div class="w-full overflow-hidden">
  <!-- Measured on its own element: its height never changes with the scale. -->
  <div bind:clientWidth={width}></div>
  <div class="relative mx-auto" style:width="{MAP_WIDTH * scale}px" style:height="{MAP_HEIGHT * scale}px">
    <div
      class="absolute top-0 left-0 origin-top-left"
      style:width="{MAP_WIDTH}px"
      style:height="{MAP_HEIGHT}px"
      style:transform="scale({scale})"
    >
      <svg class="absolute inset-0 fill-none" width={MAP_WIDTH} height={MAP_HEIGHT} aria-hidden="true">
        <g stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
          <path class="stroke-slate-300 dark:stroke-slate-700" d={lines.thumbnail} />
          <path class="stroke-slate-300 dark:stroke-slate-700" d={lines.parked} />
          <path class={waiting ? 'stroke-amber-400' : 'stroke-sky-300 dark:stroke-sky-800'} d={lines.approval} />
          <path class="stroke-sky-700 dark:stroke-sky-400" d={lines.main} />
        </g>
      </svg>

      {#each stations as s (s.id)}
        <button
          class="absolute flex size-9 -translate-1/2 items-center justify-center rounded-full"
          style:left="{s.x}px"
          style:top="{s.y}px"
          type="button"
          aria-pressed={pickedId === s.id}
          onclick={() => pick(s.id)}
        >
          <span
            class={[
              'size-5 rounded-full border-4 bg-white dark:bg-slate-950',
              pickedId === s.id ? 'border-slate-900 dark:border-slate-100' : 'border-slate-500',
            ]}
          ></span>
          <span class={['absolute top-8 whitespace-nowrap leading-tight', labelAlign[s.align]]}>
            <span class="block text-sm font-semibold">{s.name}</span>
            <span class="block text-xs text-slate-600 dark:text-slate-400">
              {(s.id === 'book' && retry) || s.label}
            </span>
          </span>
        </button>
      {/each}

      {#each snapshot?.thumbnails ?? [] as job (job.scenario)}
        <!-- Travels along the side line, so it takes the corner. -->
        <span
          class="pointer-events-none absolute top-0 left-0 size-3.5 rounded-full bg-slate-900 transition-[offset-distance] duration-600 motion-reduce:transition-none dark:bg-slate-100"
          style:offset-path="path('{lines.thumbnail}')"
          style:offset-distance="{sideLine[job.station]}px"
          aria-hidden="true"
        ></span>
      {/each}

      {#each invoices as invoice, index (invoice.scenario)}
        {const at = $derived(station(invoice.station))}
        <button
          type="button"
          aria-label="{invoiceNames[invoice.scenario].name}: past steps"
          onmouseenter={() => (hovered = invoice.scenario)}
          onmouseleave={() => (hovered = null)}
          onfocus={() => (hovered = invoice.scenario)}
          onblur={() => (hovered = null)}
          class={[
            'absolute z-10 -translate-x-1/2 rounded-md border-2 px-2 text-sm leading-5 font-semibold whitespace-nowrap',
            'transition-[left,top] duration-600 motion-reduce:transition-none',
            tones[invoice.tone],
          ]}
          style:left="{at.x}px"
          style:top="{at.y - 40 - level(index) * 28}px"
        >
          {invoiceNames[invoice.scenario].amount}
        </button>
      {/each}

      {#if past >= 0}
        {const invoice = $derived(invoices[past])}
        {const at = $derived(station(invoice.station))}
        <InvoiceHistory
          title={invoiceNames[invoice.scenario].name}
          steps={invoice.history}
          x={at.x}
          y={at.y - 40 - level(past) * 28}
        />
      {/if}

      <div aria-live="polite">
        {#if popover && past < 0}
          <StepPopover {...popover} />
        {/if}
      </div>
    </div>
  </div>
</div>
