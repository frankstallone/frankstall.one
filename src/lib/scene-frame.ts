// Give the browser a paint between expensive scene construction steps.
export function afterPaint() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0))
  })
}
