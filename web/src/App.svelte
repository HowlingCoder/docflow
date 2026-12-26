<script lang="ts">
  import { untrack } from 'svelte'
  import LineMap from './components/LineMap.svelte'
  import Sidebar from './components/Sidebar.svelte'
  import { access, restoreAccess } from './lib/access.svelte'
  import { restoreRun, run, snapshot } from './lib/run.svelte'

  restoreAccess()
  $effect(() => {
    if (access.signedIn) untrack(restoreRun)
  })
  const current = $derived(snapshot())
</script>

<p class="flex min-h-screen items-center justify-center p-8 text-center text-lg lg:hidden">
  DocFlow is best viewed on a larger screen.
</p>

<div class="hidden min-h-screen lg:flex">
  <Sidebar snapshot={current} />
  <main class="min-w-0 flex-1 self-center">
    <div class={['transition-opacity', !access.signedIn && 'opacity-40']} inert={!access.signedIn}>
      {#key run.number}
        <LineMap snapshot={current} />
      {/key}
    </div>
  </main>
</div>
