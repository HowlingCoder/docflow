<script lang="ts">
  import { theme, toggleTheme } from '../lib/theme.svelte'
</script>

<button
  class="flex items-center gap-2 self-start rounded-md py-1 text-sm text-slate-600 dark:text-slate-400"
  type="button"
  role="switch"
  aria-checked={theme.dark}
  onclick={toggleTheme}
>
  <span class="flex h-5 w-9 rounded-full bg-slate-400 p-0.5 dark:bg-slate-600">
    <span class="size-4 rounded-full bg-white dark:translate-x-4"></span>
  </span>
  Dark mode
</button>
