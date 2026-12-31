import { createApp, h, nextTick, ref } from 'vue'
import { expect, it, vi } from 'vitest'
import type { BoardShape } from '../../../../shared/boardScene'
import BoardElementInspector from '../BoardElementInspector.vue'

const shape: BoardShape = {
  id: 'db', name: 'Database', kind: 'rectangle', x: 0, y: 0, width: 80, height: 40,
  background: '#ffffff', borderColor: '#000000', cornerRadius: 0,
}
const initialStyle = { background: '#ffffff', borderColor: '#000000', cornerRadius: 0 }

function mountInspector() {
  const tab = ref<'details' | 'connections'>('details')
  const host = document.createElement('div')
  const onShapeStyle = vi.fn()
  const element = ref(shape)
  const app = createApp({
    render: () => h(BoardElementInspector, {
      element: element.value,
      tab: tab.value,
      onShapeStyle,
      onNameVisibility: showName => { element.value = { ...element.value, showName } },
      'onUpdate:tab': value => { tab.value = value },
    }, {
      details: () => h('textarea'),
      connections: () => h('p', 'Ordered connections'),
    }),
  })
  app.mount(host)
  return { host, onShapeStyle, cleanup: () => app.unmount() }
}

it('should switch between showing and hiding the canvas name when toggled', async () => {
  // Given
  const { host, cleanup } = mountInspector()
  const toggle = host.querySelector<HTMLButtonElement>('[role="switch"]')!
  const initiallyShown = toggle.getAttribute('aria-checked')

  try {
    // When
    toggle.click()
    await nextTick()
    const hidden = toggle.getAttribute('aria-checked')
    toggle.click()
    await nextTick()

    // Then
    expect(initiallyShown).toBe('true')
    expect(hidden).toBe('false')
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(host.querySelector('h2')?.textContent?.trim()).toBe('Database')
  } finally {
    cleanup()
  }
})

function appearanceToggle(host: HTMLElement, label: string) {
  const toggles = [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Shape appearance"] button[aria-controls]')]
  return toggles.find(button => button.textContent?.trim() === label)!
}

function appearanceContent(host: HTMLElement, toggle: HTMLButtonElement) {
  return host.querySelector<HTMLElement>(`[id="${toggle.getAttribute('aria-controls')}"]`)!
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

it.each(['Background', 'Border'])('should show and hide the %s settings when toggling their label', async (label) => {
  // Given
  const { host, cleanup } = mountInspector()
  const toggle = appearanceToggle(host, label)
  const content = appearanceContent(host, toggle)
  const startsCollapsed = toggle.getAttribute('aria-expanded') === 'false' && content.hasAttribute('inert')

  try {
    // When
    toggle.click()
    await nextTick()
    const opened = toggle.getAttribute('aria-expanded') === 'true' && !content.hasAttribute('inert')
    toggle.click()
    await nextTick()

    // Then
    expect(startsCollapsed).toBe(true)
    expect(opened).toBe(true)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(content.hasAttribute('inert')).toBe(true)
  } finally {
    cleanup()
  }
})

it.each([
  { section: 'Background', type: 'color', value: '#2a3050', patch: { background: '#2a3050' } },
  { section: 'Border', type: 'color', value: '#6f5577', patch: { borderColor: '#6f5577' } },
  { section: 'Border', type: 'number', value: '5.5', patch: { cornerRadius: 5.5 } },
])('should emit the inspected shape style when editing the $section $type input', async ({ section, type, value, patch }) => {
  // Given
  const { host, onShapeStyle, cleanup } = mountInspector()
  const toggle = appearanceToggle(host, section)

  try {
    // When
    toggle.click()
    await nextTick()
    const input = appearanceContent(host, toggle).querySelector<HTMLInputElement>(`input[type="${type}"]`)!
    input.value = value
    input.dispatchEvent(new Event('change', { bubbles: true }))

    // Then
    expect(onShapeStyle).toHaveBeenCalledExactlyOnceWith({ ...initialStyle, ...patch })
  } finally {
    cleanup()
  }
})

it.each([
  { section: 'Background', label: 'Transparent', patch: { background: null } },
  { section: 'Border', label: 'Cobalt', patch: { borderColor: '#2047d6' } },
  { section: 'Border', label: '8 px', patch: { cornerRadius: 8 } },
])('should emit the inspected shape style when choosing $label', async ({ section, label, patch }) => {
  // Given
  const { host, onShapeStyle, cleanup } = mountInspector()
  const toggle = appearanceToggle(host, section)

  try {
    // When
    toggle.click()
    await nextTick()
    const buttons = [...appearanceContent(host, toggle).querySelectorAll('button')]
    buttons.find(button => (button.getAttribute('aria-label') ?? button.textContent?.trim()) === label)!.click()

    // Then
    expect(onShapeStyle).toHaveBeenCalledExactlyOnceWith({ ...initialStyle, ...patch })
  } finally {
    cleanup()
  }
})
