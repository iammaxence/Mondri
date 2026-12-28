import { createApp, nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import ShapeContextMenu from '../ShapeContextMenu.vue'

function mountMenu(props: Partial<InstanceType<typeof ShapeContextMenu>['$props']>) {
  const host = document.createElement('div')
  const app = createApp(ShapeContextMenu, {
    position: { x: 20, y: 30 }, selectionSize: 2, canGroup: false, canUngroup: false, canAddToGroup: false, canStack: false,
    ...props,
  })
  app.mount(host)
  return { host, app }
}

describe('Shape context menu', () => {
  it('should request fusion when Fuse group is clicked', () => {
    // Given
    const onFuse = vi.fn()
    const { host, app } = mountMenu({ canFuse: true, onFuse })
    const button = [...host.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Fuse group')!

    try {
      // When
      button.click()

      // Then
      expect(onFuse).toHaveBeenCalledOnce()
    } finally {
      app.unmount()
    }
  })

  it('should request a copy when Duplicate is clicked', () => {
    // Given
    const onDuplicate = vi.fn()
    const { host, app } = mountMenu({ onDuplicate })

    try {
      // When
      host.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="Control+D Meta+D"]')!.click()

      // Then
      expect(onDuplicate).toHaveBeenCalledOnce()
    } finally {
      app.unmount()
    }
  })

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

  it('should reveal all four stacking actions when Layer is opened', async () => {
    // Given
    const { host, app } = mountMenu({ canStack: true })
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-expanded]')!
    const actions = host.querySelector<HTMLElement>('[aria-label="Layer actions"]')!

    try {
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(actions.style.display).toBe('none')

      // When
      toggle.click()
      await nextTick()

      // Then
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      expect(actions.style.display).not.toBe('none')
      expect([...actions.querySelectorAll('button')].map(button => button.textContent?.trim())).toEqual([
        'Put in front of…', 'Put behind…', 'Bring to front', 'Send to back',
      ])
    } finally {
      app.unmount()
    }
  })

  it('should request a stacking target when Put behind is clicked under Layer', async () => {
    // Given
    const onPickStackTarget = vi.fn()
    const { host, app } = mountMenu({ canStack: true, onPickStackTarget })
    host.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click()
    await nextTick()

    try {
      // When
      const actions = host.querySelector('[aria-label="Layer actions"]')!
      const behind = [...actions.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Put behind…')!
      behind.click()

      // Then
      expect(onPickStackTarget).toHaveBeenCalledExactlyOnceWith('behind')
    } finally {
      app.unmount()
    }
  })

  it('should close only the Layer submenu when Escape is pressed inside it', async () => {
    // Given
    const onCancel = vi.fn()
    const { host, app } = mountMenu({ canStack: true, onCancel })
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-expanded]')!
    toggle.click()
    await nextTick()

    try {
      // When
      host.querySelector('[aria-label="Layer actions"] button')!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      )
      await nextTick()

      // Then
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(onCancel).not.toHaveBeenCalled()
    } finally {
      app.unmount()
    }
  })

  it('should open Layer without moving keyboard focus when hovered with a mouse', async () => {
    // Given
    const { host, app } = mountMenu({ canStack: true })
    document.body.append(host)
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-expanded]')!
    toggle.focus()

    try {
      // When
      toggle.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
      await nextTick()

      // Then
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      expect(document.activeElement).toBe(toggle)
    } finally {
      app.unmount()
      host.remove()
    }
  })

  it('should keep the submenu open when the pointer leaves Layer and enters the submenu', async () => {
    // Given
    vi.useFakeTimers()
    const { host, app } = mountMenu({ canStack: true })
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-expanded]')!
    const actions = host.querySelector('[aria-label="Layer actions"]')!
    toggle.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await nextTick()

    try {
      // When
      toggle.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
      actions.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
      await vi.advanceTimersByTimeAsync(500)

      // Then
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
    } finally {
      app.unmount()
      vi.useRealTimers()
    }
  })

  it('should close a hovered submenu when the pointer leaves both menus', async () => {
    // Given
    vi.useFakeTimers()
    const { host, app } = mountMenu({ canStack: true })
    const toggle = host.querySelector<HTMLButtonElement>('button[aria-expanded]')!
    toggle.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await nextTick()

    try {
      // When
      toggle.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
      await vi.advanceTimersByTimeAsync(500)

      // Then
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
    } finally {
      app.unmount()
      vi.useRealTimers()
    }
  })
})
