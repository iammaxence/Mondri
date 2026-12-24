import { createApp, nextTick } from 'vue'
import { expect, it, vi } from 'vitest'
import type { BoardShape } from '../../../../shared/boardScene'
import BoardConnectionsPanel from '../BoardConnectionsPanel.vue'

it('should request a predecessor when the searched element is added before the inspected one', async () => {
  // Given
  const element: BoardShape = { id: 'api', name: 'API', kind: 'rectangle', x: 0, y: 0, width: 80, height: 40 }
  const scene = [element, { ...element, id: 'db', name: 'Database' }, { ...element, id: 'ui', name: 'Client UI' }]
  const host = document.createElement('div')
  const onConnect = vi.fn()
  const app = createApp(BoardConnectionsPanel, { scene, element, relationships: [], message: '', onConnect })
  app.mount(host)

  try {
    // When
    const input = host.querySelector<HTMLInputElement>('input[type="search"]')!
    input.value = 'client'
    input.dispatchEvent(new Event('input'))
    const direction = host.querySelector('select')!
    direction.value = 'before'
    direction.dispatchEvent(new Event('change'))
    await nextTick()
    host.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))

    // Then
    expect(onConnect).toHaveBeenCalledExactlyOnceWith('ui', 'api')
  } finally {
    app.unmount()
  }
})
