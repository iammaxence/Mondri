import { describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import WorkspaceIdentityEditor from '../WorkspaceIdentityEditor.vue'

describe('Workspace identity editor', () => {
  it('should save the chosen preset with additional pigments when the identity form is submitted', async () => {
    // Given
    const onSave = vi.fn()
    const host = document.createElement('div')
    const app = createApp(WorkspaceIdentityEditor, { seed: 'alpha', busy: false, onSave })
    app.mount(host)

    try {
      // When
      const cobalt = [...host.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Cobalt')!
      cobalt.click()
      await nextTick()
      const red = [...host.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Red')!
      red.click()
      await nextTick()
      host.querySelector('form')!.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))

      // Then
      expect(onSave).toHaveBeenCalledExactlyOnceWith(['blue', 'red'])
      expect(red.getAttribute('aria-pressed')).toBe('true')
    } finally {
      app.unmount()
    }
  })
})
