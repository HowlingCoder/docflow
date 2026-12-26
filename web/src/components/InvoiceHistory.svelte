<script lang="ts">
  import { MAP_HEIGHT, MAP_WIDTH, station } from '../lib/map'
  import type { PastStep } from '../lib/run.svelte'

  interface Props {
    title: string
    steps: PastStep[]
    /** Top centre of the hovered invoice. */
    x: number
    y: number
  }

  let { title, steps, x, y }: Props = $props()

  const WIDTH = 270
  const left = $derived(Math.min(Math.max(x - WIDTH / 2, 8), MAP_WIDTH - WIDTH - 8))
</script>

<div
  class="pointer-events-none absolute z-20 rounded-lg border border-slate-300 bg-white p-3 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900"
  role="tooltip"
  style:width="{WIDTH}px"
  style:left="{left}px"
  style:bottom="{MAP_HEIGHT - y + 6}px"
>
  <p class="font-semibold">{title}</p>
  <ol class="mt-1">
    {#each steps as step, index (index)}
      <li class="flex justify-between gap-3">
        <span>{station(step.station).name}{step.note ? ` · ${step.note}` : ''}</span>
        <span class="text-slate-600 tabular-nums dark:text-slate-400">{step.after}</span>
      </li>
    {/each}
  </ol>
</div>
