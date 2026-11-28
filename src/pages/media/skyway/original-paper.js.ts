import original from '../../../shaders/3d-paper/sources/3d-paper.html?raw'
import newsprint from '../../../shaders/3d-paper/newsprint.js?raw'

export const prerender = true

// Serve the registered original's r149 runtime, GLSL and material hook as a
// single module. The certificate artwork and the other demos stay out of it.
function sourceBetween(start: string, end: string) {
  const from = original.indexOf(start)
  const to = original.indexOf(end, from + start.length)
  if (from === -1 || to === -1)
    throw new Error('ThreeUI original source changed')
  return original.slice(from, to)
}

export function GET() {
  const runtime = sourceBetween('<script>', '</script>').slice(
    '<script>'.length,
  )
  const wave = sourceBetween('const WAVE =', 'const tex = makeCertTexture();')
  const hook = sourceBetween('mat.onBeforeCompile =', 'const mesh  =')
  // Use the UMD bundle's local CommonJS branch, keeping r149 off window.
  const module = [
    'const exports = {}; const module = { exports };',
    runtime,
    'const T = module.exports;',
    wave,
    'function applyOriginalShader(mat, uni) {',
    hook,
    '}',
    newsprint,
  ].join('\n')
  return new Response(module, {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
  })
}
