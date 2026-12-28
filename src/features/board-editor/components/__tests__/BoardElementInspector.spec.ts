import { createApp, h, nextTick, ref } from 'vue'
import { expect, it, vi } from 'vitest'
import type { BoardShape } from '../../../../shared/boardScene'
import BoardElementInspector from '../BoardElementInspector.vue'

const shape: BoardShape = {
  id: 'db', name: 'Database', kind: 'rectangle', x: 0, y: 0, width: 80, height: 40,
  background: '#ffffff', cornerRadius: 0,
}

function mountInspector() {
  const tab = ref<'details' | 'connections'>('details')
  const host = document.createElement('div')
  const onShapeStyle = vi.fn()
  const app = createApp({
    render: () => h(BoardElementInspector, {
      element: shape,
      tab: tab.value,
      onShapeStyle,
      'onUpdate:tab': value => { tab.value = value },
    }, {
      details: () => h('textarea'),
      connections: () => h('p', 'Ordered connections'),
    }),
  })
  app.mount(host)
  return { host, onShapeStyle, cleanup: () => app.unmount() }
}

it('should keep the details mounted when switching between details and connections', async () => {
  // Given
  const { host, cleanup } = mountInspector()
  const input = host.querySelector('textarea')!
  input.value = 'Draft note'

  try {
    // When
    const [details, connections] = host.querySelectorAll<HTMLButtonElement>('.inspector-switch button')
    connections!.click()
    await nextTick()
    details!.click()
    await nextTick()

    // Then
    expect(details?.getAttribute('aria-pressed')).toBe('true')
    expect(host.querySelector('textarea')?.value).toBe('Draft note')
  } finally {
    cleanup()
  }
})

it.each([
  { type: 'color', value: '#2a3050', style: { background: '#2a3050', cornerRadius: 0 } },
  { type: 'number', value: '5.5', style: { background: '#ffffff', cornerRadius: 5.5 } },
])('should emit the inspected shape style when changing the $type input', ({ type, value, style }) => {
  // Given
  const { host, onShapeStyle, cleanup } = mountInspector()
  const input = host.querySelector<HTMLInputElement>(`[aria-label="Shape appearance"] input[type="${type}"]`)!

  try {
    // When
    input.value = value
    input.dispatchEvent(new Event('change', { bubbles: true }))

    // Then
    expect(onShapeStyle).toHaveBeenCalledExactlyOnceWith(style)
  } finally {
    cleanup()
  }
})

it.each([
  { label: 'Transparent', style: { background: null, cornerRadius: 0 } },
  { label: '8 px', style: { background: '#ffffff', cornerRadius: 8 } },
])('should emit the inspected shape style when choosing $label', ({ label, style }) => {
  // Given
  const { host, onShapeStyle, cleanup } = mountInspector()
  const buttons = [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Shape appearance"] button')]

  try {
    // When
    buttons.find(button => button.textContent?.trim() === label)!.click()

    // Then
    expect(onShapeStyle).toHaveBeenCalledExactlyOnceWith(style)
  } finally {
    cleanup()
  }
})
