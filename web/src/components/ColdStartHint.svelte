<script lang="ts">
  import { coldStart } from '../lib/coldStart.svelte'
</script>

<div role="status">
  {#if coldStart.visible}
    <p class="text-sm text-slate-600 dark:text-slate-400">
      Azure is waking up the function. This can take a few seconds.
    </p>
  {/if}
</div>
