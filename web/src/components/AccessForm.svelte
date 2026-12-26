<script lang="ts">
  let { onopen }: { onopen: () => void } = $props()
  let code = $state('')

  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (code.trim()) onopen()
  }
</script>

<p class="text-slate-600 dark:text-slate-400">Watch an invoice travel through Azure, station by station.</p>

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
  <button
    class="rounded-md bg-slate-900 px-3 py-2 font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
    type="submit"
  >
    Open demo
  </button>
</form>
