export type ConnectorStyle = ReturnType<typeof readConnectorStyle>

const numericTokens = {
  strokeWidth: ['stroke-width', 1.5],
  hitWidth: ['hit-width', 12],
  routingGap: ['routing-gap', 18],
  bendRadius: ['bend-radius', 26],
  arrowLength: ['arrow-length', 9],
  arrowWidth: ['arrow-width', 8],
  labelSize: ['label-size', 13],
  labelOffset: ['label-offset', 18],
  restOpacity: ['rest-opacity', 0.72],
  particleRadius: ['particle-radius', 3.5],
  particleSpeed: ['particle-speed', 150],
  rippleStart: ['ripple-start', 4],
  rippleEnd: ['ripple-end', 14],
  rippleWidth: ['ripple-width', 1],
  rippleOpacity: ['ripple-opacity', 0.46],
} as const

// Invert the x coordinate of CSS ease-out (0, 0, 0.58, 1) to obtain the y coordinate.
function easeOut(progress: number) {
  if (progress === 0 || progress === 1) {
    return progress
  }
  let low = 0
  let high = 1
  for (let iteration = 0; iteration < 16; iteration++) {
    const t = (low + high) / 2
    const x = 3 * (1 - t) * t * t * 0.58 + t ** 3
    if (x < progress) {
      low = t
    } else {
      high = t
    }
  }
  const t = (low + high) / 2
  return t * t * (3 - 2 * t)
}

// Canvas consumers may mount without the app stylesheet, such as in renderer tests.
export function readConnectorStyle(styles?: CSSStyleDeclaration, reducedMotion = false) {
  function token(name: string) {
    return styles?.getPropertyValue('--connector-' + name).trim() ?? ''
  }

  function duration(name: string, fallback: number) {
    const value = token(name)
    const number = Number.parseFloat(value)
    return Number.isFinite(number) ? number * (value.endsWith('ms') ? 1 : 1000) : fallback
  }

  const metrics = Object.fromEntries(Object.entries(numericTokens).map(([key, [name, fallback]]) => {
    const number = Number.parseFloat(token(name))
    return [key, Number.isFinite(number) ? number : fallback]
  })) as Record<keyof typeof numericTokens, number>

  return {
    ...metrics,
    color: token('color') || styles?.color || '#555560',
    accent: token('accent') || styles?.getPropertyValue('--workspace-accent').trim() || '#244bff',
    emphasisDuration: reducedMotion ? 0 : duration('emphasis-duration', 180),
    rippleDuration: duration('ripple-duration', 500),
    pause: duration('pulse-pause', 360),
    easing: token('easing') === 'linear' ? (progress: number) => progress : easeOut,
    reducedMotion,
  }
}

export function observeConnectorStyle(host: HTMLElement, update: (style: ConnectorStyle) => void) {
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const refresh = () => update(readConnectorStyle(getComputedStyle(host), motion?.matches))
  const observer = new MutationObserver(refresh)
  for (let ancestor = host.parentElement; ancestor; ancestor = ancestor.parentElement) {
    observer.observe(ancestor, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-workspace-identity', 'style'] })
  }
  motion?.addEventListener('change', refresh)
  refresh()
  return () => {
    observer.disconnect()
    motion?.removeEventListener('change', refresh)
  }
}
