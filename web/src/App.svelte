<script lang="ts">
  import LineMap from './components/LineMap.svelte'
  import Sidebar from './components/Sidebar.svelte'
  import { examples } from './lib/example'
  import type { ChoiceId } from './lib/scenarios'

  // Stage 1: no real check yet, the form only switches the view.
  let signedIn = $state(false)
  let choice = $state<ChoiceId | null>(null)
  const snapshot = $derived(choice ? examples[choice] : null)
</script>

<p class="flex min-h-screen items-center justify-center p-8 text-center text-lg lg:hidden">
  DocFlow is best viewed on a larger screen.
</p>

<div class="hidden min-h-screen lg:flex">
  <Sidebar {signedIn} {choice} {snapshot} onopen={() => (signedIn = true)} onchoose={(id) => (choice = id)} />
  <main class="min-w-0 flex-1 self-center">
    <div class={['transition-opacity', !signedIn && 'opacity-40']} inert={!signedIn}>
      {#key choice}
        <LineMap {snapshot} />
      {/key}
    </div>
  </main>
</div>
