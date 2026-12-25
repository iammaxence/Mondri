import { createApp, h, nextTick, ref } from 'vue'
import { expect, it } from 'vitest'
import type { BoardShape } from '../../../../shared/boardScene'
import BoardElementInspector from '../BoardElementInspector.vue'

it('should keep the details mounted when switching between details and connections', async () => {
  // Given
  const element: BoardShape = { id: 'db', name: 'Database', kind: 'rectangle', x: 0, y: 0, width: 80, height: 40 }
  const tab = ref<'details' | 'connections'>('details')
  const host = document.createElement('div')
  const app = createApp({
    render: () => h(BoardElementInspector, {
      element,
      tab: tab.value,
      'onUpdate:tab': value => { tab.value = value },
    }, {
      details: () => h('textarea'),
      connections: () => h('p', 'Ordered connections'),
    }),
  })
  app.mount(host)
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
    app.unmount()
  }
})
