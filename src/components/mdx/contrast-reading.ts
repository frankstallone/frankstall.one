// Compare the full ratio before formatting it for the WCAG AA readout.
export function contrastReading(ratio: number) {
  const rounded = ratio.toFixed(2)
  const belowCutoff = [3, 4.5].some(
    (cutoff) => Number(rounded) === cutoff && ratio < cutoff,
  )
  const value = belowCutoff ? `<${rounded}` : rounded
  if (ratio >= 4.5)
    return { value, state: 'pass', label: 'Meets AA for normal text' }
  if (ratio >= 3)
    return { value, state: 'large', label: 'AA for large text only' }
  return { value, state: 'fail', label: 'Below AA for text' }
}
