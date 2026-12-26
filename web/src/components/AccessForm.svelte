<script lang="ts">
  import { access, signIn } from '../lib/access.svelte'
  import ColdStartHint from './ColdStartHint.svelte'

  let code = $state('')

  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (code.trim()) void signIn(code.trim())
  }
</script>

<p class="text-slate-600 dark:text-slate-400">Watch an invoice travel through Azure, station by station.</p>

{#if access.checking}
  <div class="flex items-center gap-3" role="status">
    <span
      class="size-6 shrink-0 animate-spin rounded-full border-3 border-slate-300 border-t-slate-900 motion-reduce:animate-none dark:border-slate-700 dark:border-t-slate-100"
      aria-hidden="true"
    ></span>
    Checking your code …
  </div>
{:else}
  <form class="flex flex-col gap-3" onsubmit={submit}>
    <label class="flex flex-col gap-1 font-medium">
      Access code
      <input
        class="rounded-md border border-slate-400 bg-white px-3 py-2 font-normal dark:border-slate-600 dark:bg-slate-950"
        type="password"
        autocomplete="off"
        required
        bind:value={code}
      />
    </label>
    {#if access.error}
      <p class="text-sm text-red-700 dark:text-red-400" role="alert">{access.error}</p>
    {/if}
    <button
      class="rounded-md bg-slate-900 px-3 py-2 font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
      type="submit"
    >
      Open demo
    </button>
  </form>
{/if}

<ColdStartHint />
