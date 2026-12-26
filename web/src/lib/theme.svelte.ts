const KEY = 'theme'
const system = matchMedia('(prefers-color-scheme: dark)')
const stored = localStorage.getItem(KEY)

export const theme = $state({ dark: stored ? stored === 'dark' : system.matches })

function apply(dark: boolean) {
  theme.dark = dark
  document.documentElement.classList.toggle('dark', dark)
}

// Follow the system until the switch is used.
system.addEventListener('change', (event) => {
  if (!localStorage.getItem(KEY)) apply(event.matches)
})

export function toggleTheme() {
  apply(!theme.dark)
  localStorage.setItem(KEY, theme.dark ? 'dark' : 'light')
}
