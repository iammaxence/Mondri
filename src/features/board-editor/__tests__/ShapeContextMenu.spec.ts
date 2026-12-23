import { createApp } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import ShapeContextMenu from '../ShapeContextMenu.vue'

function mountMenu(props: Partial<InstanceType<typeof ShapeContextMenu>['$props']>) {
  const host = document.createElement('div')
  const app = createApp(ShapeContextMenu, {
    position: { x: 20, y: 30 }, selectionSize: 2, canGroup: false, canUngroup: false, canAddToGroup: false,
    ...props,
  })
  app.mount(host)
  return { host, app }
}

describe('Shape context menu', () => {
  it('should request grouping when the Group button is clicked', () => {
    // Given
    const onGroup = vi.fn()
    const { host, app } = mountMenu({ canGroup: true, onGroup })

    try {
      // When
      host.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="G"]')!.click()

      // Then
      expect(onGroup).toHaveBeenCalledOnce()
    } finally {
      app.unmount()
    }
  })

  it('should request addition when Add to group is clicked for an eligible selection', () => {
    // Given
    const onAddToGroup = vi.fn()
    const { host, app } = mountMenu({ selectionSize: 3, canUngroup: true, canAddToGroup: true, onAddToGroup })

    try {
      const add = [...host.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Add to group')!

      // When
      add.click()

      // Then
      expect(onAddToGroup).toHaveBeenCalledOnce()
    } finally {
      app.unmount()
    }
  })

  it('should request ungrouping when the Ungroup button is clicked', () => {
    // Given
    const onUngroup = vi.fn()
    const { host, app } = mountMenu({ canUngroup: true, onUngroup })

    try {
      // When
      host.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="Shift+G"]')!.click()

      // Then
      expect(onUngroup).toHaveBeenCalledOnce()
    } finally {
      app.unmount()
    }
  })
})
