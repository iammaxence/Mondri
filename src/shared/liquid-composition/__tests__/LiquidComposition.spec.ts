import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import LiquidComposition from '../LiquidComposition.vue'

function mountComposition(animate = true) {
  const colors = ref(['blue'])
  const host = document.createElement('div')
  const app = createApp({
    render: () => h(LiquidComposition, { colors: colors.value, seed: 'alpha', width: '12rem', height: '3rem', animate }),
  })
  app.mount(host)
  return { app, host, colors }
}

function motionPreference(matches: boolean) {
  const query = Object.assign(new EventTarget(), { matches })
  vi.stubGlobal('matchMedia', vi.fn(() => query))
  return query
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('LiquidComposition', () => {
  it('should preserve the configured dimensions when switching to another palette', async () => {
    // Given
    motionPreference(false)
    const { app, host, colors } = mountComposition(false)
    const surface = host.querySelector<HTMLElement>('.liquid-composition')!

    try {
      // When
      colors.value = ['red', 'yellow']
      await nextTick()

      // Then
      expect(host.querySelector('.liquid-composition')).toBe(surface)
      expect(surface.style.inlineSize).toBe('12rem')
      expect(surface.style.blockSize).toBe('3rem')
      expect(surface.querySelector<HTMLElement>('.liquid-field')?.style.getPropertyValue('--liquid-primary')).toBe('red')
    } finally {
      app.unmount()
    }
  })

  it('should replace the previous layer immediately when reduced motion is enabled', async () => {
    // Given
    const query = motionPreference(false)
    const { app, host, colors } = mountComposition()
    query.matches = true
    query.dispatchEvent(new Event('change'))
    await nextTick()

    try {
      // When
      colors.value = ['yellow']
      await nextTick()

      // Then
      const layers = host.querySelectorAll<HTMLElement>('.liquid-field')
      expect(layers).toHaveLength(1)
      expect(layers[0]?.style.getPropertyValue('--liquid-primary')).toBe('yellow')
      expect(layers[0]?.className).toBe('liquid-field')
    } finally {
      app.unmount()
    }
  })
})
