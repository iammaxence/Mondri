export function liquidComposition(colors: readonly string[], seed: string) {
  // A workspace ID produces the same curves on every device and reload.
  let hash = 5381
  for (const character of seed) {
    hash = (Math.imul(hash, 33) ^ character.codePointAt(0)!) >>> 0
  }

  const primary = colors[0] ?? 'var(--workspace-pigment-primary)'
  const secondary = colors[1] ?? primary
  const tertiary = colors.at(-1) ?? secondary
  const bands = colors.length > 3
    ? colors.map((color, index) => `${color} ${18 + (index * 70) / (colors.length - 1)}%`).join(', ')
    : `${primary} 26%, ${secondary} 60%, ${tertiary} 86%`

  return {
    '--liquid-bands': bands,
    '--liquid-primary': primary,
    '--liquid-secondary': secondary,
    '--liquid-tertiary': tertiary,
    '--liquid-wave-angle': `${-12 - hash % 11}deg`,
    '--liquid-sheet-angle': `${-4 - ((hash >>> 5) % 8)}deg`,
    '--liquid-wave-height': `${44 + ((hash >>> 10) % 17)}%`,
    '--liquid-wave-curve': `${55 + ((hash >>> 15) % 19)}%`,
    '--liquid-highlight-x': `${25 + ((hash >>> 20) % 39)}%`,
  }
}
