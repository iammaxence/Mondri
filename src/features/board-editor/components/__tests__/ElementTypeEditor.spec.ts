import { createApp, nextTick } from 'vue'
import { expect, it, vi } from 'vitest'
import type { ElementType } from '../../../../shared/elementMetadata'
import ElementTypeEditor from '../ElementTypeEditor.vue'

it('should save a revised definition when an existing type is edited', async () => {
  // Given
  const type: ElementType = { id: 'database', name: 'Database', fields: [{ id: 'port', name: 'Port', kind: 'number' }] }
  const saveType = vi.fn().mockResolvedValue(undefined)
  const onClose = vi.fn()
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(ElementTypeEditor, { types: [type], saveType, onClose })
  app.mount(host)

  try {
    // When
    const select = host.querySelector('select')!
    select.value = type.id
    select.dispatchEvent(new Event('change'))
    await nextTick()
    const name = host.querySelector('input')!
    name.value = 'Database server'
    name.dispatchEvent(new Event('input'))
    await nextTick()
    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await nextTick()

    // Then
    expect(saveType).toHaveBeenCalledExactlyOnceWith({ name: 'Database server', fields: type.fields }, type.id)
    expect(onClose).toHaveBeenCalledOnce()
  } finally {
    app.unmount()
    host.remove()
  }
})
