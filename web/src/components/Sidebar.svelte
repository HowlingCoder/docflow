<script lang="ts">
  import type { Snapshot } from '../lib/example'
  import { scenarios, type ChoiceId } from '../lib/scenarios'
  import AccessForm from './AccessForm.svelte'
  import ThemeSwitch from './ThemeSwitch.svelte'

  interface Props {
    signedIn: boolean
    choice: ChoiceId | null
    snapshot: Snapshot | null
    onopen: () => void
    onchoose: (id: ChoiceId) => void
  }

  let { signedIn, choice, snapshot, onopen, onchoose }: Props = $props()

  const current = $derived(scenarios.find((s) => s.id === choice))

  function phase(id: ChoiceId): string | undefined {
    if (!snapshot) return
    if (id !== 'all') return snapshot.invoices.find((i) => i.scenario === id)?.phase
    if (choice !== 'all') return
    const done = snapshot.invoices.filter((i) => i.tone === 'booked' || i.tone === 'stopped').length
    return `${done} of ${snapshot.invoices.length} done`
  }
</script>

<aside class="flex w-85 shrink-0 flex-col gap-6 bg-slate-50 p-6 dark:bg-slate-900">
  <h1 class="text-3xl font-bold">DocFlow</h1>

  {#if !signedIn}
    <AccessForm {onopen} />
  {:else}
    <div class="min-h-28">
      {#if current}
        <h2 class="text-lg font-semibold">{current.heading}</h2>
        <p class="text-slate-600 dark:text-slate-400">{current.text}</p>
      {:else}
        <p class="text-slate-600 dark:text-slate-400">
          An invoice arrives and travels through Azure. Pick a scenario and watch which service does what.
        </p>
      {/if}
    </div>

    <div class="flex flex-col gap-2">
      {#each scenarios as scenario (scenario.id)}
        <button
          class={[
            'flex items-center justify-between gap-3 rounded-md border bg-white px-3 py-2 text-left font-medium dark:bg-slate-950',
            scenario.id === choice
              ? 'border-slate-900 dark:border-slate-100'
              : 'border-slate-300 dark:border-slate-700',
          ]}
          type="button"
          aria-pressed={scenario.id === choice}
          onclick={() => onchoose(scenario.id)}
        >
          {scenario.button}
          {#if phase(scenario.id)}
            <span class="shrink-0 text-sm font-normal text-slate-600 dark:text-slate-400">{phase(scenario.id)}</span>
          {/if}
        </button>
      {/each}
    </div>

    <p class="text-sm text-slate-600 dark:text-slate-400">Click a station to see what it does.</p>
    <div class="mt-auto flex flex-col">
      <ThemeSwitch />
    </div>
  {/if}
</aside>
