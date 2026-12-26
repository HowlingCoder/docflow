// The access code: read from the link, check, keep, clear.
import { checkAccess } from './api'
import { withColdStartHint } from './coldStart.svelte'

const KEY = 'docflow.code'
const WRONG = 'This code does not work.'

export const access = $state({
  code: '',
  signedIn: false,
  checking: false,
  error: '',
})

export async function signIn(code: string) {
  access.checking = true
  access.error = ''
  try {
    // Header values must be printable ASCII, anything else cannot be a key.
    const status = /^[\x21-\x7e]+$/.test(code) ? (await withColdStartHint(checkAccess(code))).status : 401
    if (status === 204) {
      sessionStorage.setItem(KEY, code)
      access.code = code
      access.signedIn = true
    } else if (status === 401) {
      signOut()
    }
  } catch {
    // No connection: stay on the form, the button works again.
  } finally {
    access.checking = false
  }
}

/** Called for every 401. */
export function signOut() {
  sessionStorage.removeItem(KEY)
  access.code = ''
  access.signedIn = false
  access.error = WRONG
}

/** Checks the code from an invitation link (#code=...) or from this tab's storage. */
export function restoreAccess() {
  // Read once and thrown away, nothing reacts to it.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const fromLink = new URLSearchParams(location.hash.slice(1)).get('code')
  if (fromLink !== null) history.replaceState(null, '', location.pathname + location.search)
  const code = fromLink || sessionStorage.getItem(KEY)
  if (code) void signIn(code)
}
