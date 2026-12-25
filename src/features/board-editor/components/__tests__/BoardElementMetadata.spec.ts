import { createApp, nextTick } from 'vue'
import { expect, it, vi } from 'vitest'
import type { BoardShape } from '../../../../shared/boardScene'
import BoardElementMetadata from '../BoardElementMetadata.vue'

it('should submit preset and custom values when element details are saved', async () => {
  // Given
  const element: BoardShape = { id: 'db', name: 'Rectangle 1', kind: 'rectangle', x: 0, y: 0, width: 80, height: 40 }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([
    { id: 'database', name: 'Database', fields: [{ id: 'port', name: 'Port', kind: 'number' }] },
  ])))
  const onSave = vi.fn()
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(BoardElementMetadata, { element, onSave })
  app.mount(host)

  try {
    const typeSelect = host.querySelector('select')!
    await vi.waitFor(() => expect(typeSelect.disabled).toBe(false))

    // When
    typeSelect.value = 'database'
    typeSelect.dispatchEvent(new Event('change'))
    await nextTick()
    const notes = host.querySelector('textarea')!
    notes.value = 'Stores project records.'
    notes.dispatchEvent(new Event('input'))
    const port = host.querySelector<HTMLInputElement>('input[type="number"]')!
    port.value = '5432'
    port.dispatchEvent(new Event('input'))
    Array.from(host.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Add field')!.click()
    await nextTick()
    const custom = host.querySelectorAll('fieldset')[1]!
    const name = custom.querySelector('input')!
    name.value = 'Public'
    name.dispatchEvent(new Event('input'))
    const kind = custom.querySelector('select')!
    kind.value = 'boolean'
    kind.dispatchEvent(new Event('change'))
    await nextTick()
    const value = custom.querySelectorAll('select')[1]!
    value.value = 'false'
    value.dispatchEvent(new Event('change'))
    await nextTick()
    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()

    // Then
    expect(onSave).toHaveBeenCalledExactlyOnceWith('Rectangle 1', {
      notes: 'Stores project records.',
      type: { id: 'database', name: 'Database' },
      fields: [
        { id: 'port', name: 'Port', kind: 'number', value: 5432 },
        { id: expect.any(String), name: 'Public', kind: 'boolean', value: false },
      ],
    })
  } finally {
    app.unmount()
    host.remove()
    vi.unstubAllGlobals()
  }
})
