import { contrastReading } from './contrast-reading'

// Prism starter palette, in primary, secondary, highlight order. These are the
// sRGB hex exports from Tonal Foundry’s buildScale with the original seed keys.
// Source: frankstallone/f4-tonal-foundry @ a1f8a23, src/lib/palettes.ts.
export const prismWeights = [
  ['000', '#ffffff', '#ffffff', '#ffffff'],
  ['025', '#f4f9fd', '#f9f8f7', '#fff7e6'],
  ['050', '#e9f2fa', '#f2f0ed', '#ffefce'],
  ['075', '#ddebf8', '#edeae5', '#ffe7b4'],
  ['100', '#d2e5f5', '#e6e2db', '#ffdf9a'],
  ['150', '#bcd8f0', '#d9d3c9', '#ffcd5d'],
  ['200', '#a6cbea', '#cec6b9', '#ffc107'],
  ['250', '#8fbee5', '#c2b8a8', '#e9b006'],
  ['300', '#79b1df', '#b5aa97', '#d8a305'],
  ['350', '#62a4d9', '#aa9c87', '#c79604'],
  ['400', '#4997d3', '#9e8f77', '#b78903'],
  ['450', '#2b89cd', '#938267', '#a77d03'],
  ['500', '#007cc6', '#867356', '#967102'],
  ['550', '#0070c1', '#7a684d', '#886502'],
  ['600', '#0062aa', '#6c5c43', '#795a01'],
  ['650', '#005696', '#5f5039', '#6a4e01'],
  ['700', '#004a81', '#52442f', '#5b4301'],
  ['750', '#003e6f', '#463927', '#4d3801'],
  ['800', '#00325b', '#3a2f1e', '#402e00'],
  ['850', '#00284a', '#2d2416', '#322300'],
  ['900', '#001d39', '#211a0f', '#251a00'],
  ['925', '#001830', '#1c160c', '#1f1500'],
  ['950', '#001226', '#161008', '#181000'],
  ['975', '#000a19', '#0c0804', '#0e0800'],
  ['999', '#000000', '#000000', '#000000'],
] as const

export function relativeLuminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// Measure the actual sRGB export used by the article, including its rounding.
export function swatchMetrics(hex: string) {
  const y = relativeLuminance(hex)
  // D65 L* has a linear segment near black.
  const lightness =
    y > (6 / 29) ** 3 ? 116 * Math.cbrt(y) - 16 : (29 / 3) ** 3 * y
  return {
    lightness: lightness.toFixed(2),
    onWhite: contrastReading(1.05 / (y + 0.05)).value + ':1',
    onBlack: contrastReading((y + 0.05) / 0.05).value + ':1',
  }
}

// An achromatic linear-sRGB color with channels Y, Y, Y has the same
// relative luminance (and therefore the same D65 L*) as the original.
export function neutralAtSameLightness(hex: string) {
  const y = relativeLuminance(hex)
  return `color(srgb-linear ${y} ${y} ${y})`
}
