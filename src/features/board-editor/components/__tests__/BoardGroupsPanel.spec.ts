import { createApp, nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import BoardGroupsPanel from '../BoardGroupsPanel.vue'
import type { BoardShape } from '../../../../shared/boardScene'

const element: BoardShape = {
  id: 'api', name: 'API', groupId: 'diagram', kind: 'rectangle', x: 0, y: 0, width: 40, height: 40,
}

describe('Board groups panel', () => {
  it('should rename a member when Enter is pressed in its name field', async () => {
    // Given
    const host = document.createElement('div')
    const onRename = vi.fn()
    const app = createApp(BoardGroupsPanel, {
      scene: [element], groups: [{ id: 'diagram', name: 'Backend' }], selectedIds: new Set(), canAdd: false, onRename,
    })
    app.mount(host)
    host.querySelector<HTMLButtonElement>('[aria-label="Members of Backend"]')!.click()
    await nextTick()
    host.querySelector<HTMLButtonElement>('[aria-label="Rename element API"]')!.click()
    await nextTick()

    try {
      // When
      const input = host.querySelector<HTMLInputElement>('[aria-label="Element name"]')!
      input.value = ' Gateway '
      input.dispatchEvent(new Event('input'))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))

      // Then
      expect(onRename).toHaveBeenCalledExactlyOnceWith('element', 'api', 'Gateway')
    } finally {
      app.unmount()
    }
  })
})
