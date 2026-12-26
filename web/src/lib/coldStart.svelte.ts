const AFTER_MS = 3000

export const coldStart = $state({ visible: false })

/** Shows the hint while a call has not been answered for 3 seconds. */
export async function withColdStartHint<T>(call: Promise<T>): Promise<T> {
  const timer = setTimeout(() => (coldStart.visible = true), AFTER_MS)
  try {
    return await call
  } finally {
    clearTimeout(timer)
    coldStart.visible = false
  }
}
