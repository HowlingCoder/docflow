<script lang="ts">
  import { access } from '../lib/access.svelte'
  import { run, startRun, type Snapshot } from '../lib/run.svelte'
  import { scenarios, type ChoiceId } from '../lib/scenarios'
  import AccessForm from './AccessForm.svelte'
  import ColdStartHint from './ColdStartHint.svelte'
  import ThemeSwitch from './ThemeSwitch.svelte'

  let { snapshot }: { snapshot: Snapshot | null } = $props()

  const current = $derived(scenarios.find((s) => s.id === run.choice))

  function phase(id: ChoiceId): string | undefined {
    if (id !== run.choice || id === 'all' || !run.tracks.length) return
    return snapshot?.invoices.find((i) => i.scenario === id)?.phase ?? 'Next up'
  }
</script>

<aside class="flex w-85 shrink-0 flex-col gap-6 bg-slate-50 p-6 dark:bg-slate-900">
  <h1 class="text-3xl font-bold">DocFlow</h1>

  {#if !access.signedIn}
    <AccessForm />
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
            'disabled:opacity-60',
            scenario.id === run.choice
              ? 'border-slate-900 dark:border-slate-100'
              : 'border-slate-300 dark:border-slate-700',
          ]}
          type="button"
          aria-pressed={scenario.id === run.choice}
          disabled={run.active || scenario.id === 'all'}
          onclick={() => scenario.id !== 'all' && startRun(scenario.id)}
        >
          {scenario.button}
          {#if phase(scenario.id)}
            <span class="shrink-0 text-sm font-normal text-slate-600 dark:text-slate-400">{phase(scenario.id)}</span>
          {/if}
        </button>
      {/each}
    </div>

    <ColdStartHint />
    <div role="status">
      {#if run.notice}
        <p class="font-medium">{run.notice}</p>
      {/if}
    </div>

    <p class="text-sm text-slate-600 dark:text-slate-400">Click a station to see what it does.</p>
    <div class="mt-auto flex flex-col">
      <ThemeSwitch />
    </div>
  {/if}
</aside>
