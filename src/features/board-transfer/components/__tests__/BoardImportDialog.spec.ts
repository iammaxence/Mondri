import { createApp, nextTick } from 'vue'
import { expect, it, vi } from 'vitest'
import BoardImportDialog from '../BoardImportDialog.vue'
import { boardTransferApi } from '../../services/boardTransferApi'

it.each([false, true])('should import reviewed instructions only when selected (%s)', async (applyInstructions) => {
  // Given
  const file = new File(['archive'], 'board.zip')
  const inspect = vi.spyOn(boardTransferApi, 'inspect').mockResolvedValue({
    name: 'Checkout', elements: 4, connections: 3, images: 1, instructions: 'Keep writes idempotent.',
  })
  const imported = vi.spyOn(boardTransferApi, 'import').mockResolvedValue({
    id: 'imported', workspaceId: 'target', name: 'Checkout', instructions: '',
  })
  const commit = vi.fn(async (create: () => Promise<unknown>) => {
    await create()
    return true
  })
  const host = document.createElement('div')
  document.body.append(host)
  const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal')
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: vi.fn() })
  const app = createApp(BoardImportDialog, {
    workspaces: [{ id: 'target', name: 'Destination' }], commit, saveError: '',
  })
  app.mount(host)

  try {
    // When
    const input = host.querySelector('input')!
    Object.defineProperty(input, 'files', { value: [file] })
    input.dispatchEvent(new Event('change'))
    await nextTick()
    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await vi.waitFor(() => expect(host.querySelector('dl')?.textContent).toContain('Checkout'))
    const instructions = host.querySelector<HTMLInputElement>('input[type="checkbox"]')!
    expect(instructions.checked).toBe(false)
    expect(host.querySelector('pre')?.textContent).toBe('Keep writes idempotent.')
    if (applyInstructions) {
      instructions.click()
    }
    const importedBeforeConfirmation = imported.mock.calls.length
    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()

    // Then
    expect(inspect).toHaveBeenCalledExactlyOnceWith('target', file)
    expect(importedBeforeConfirmation).toBe(0)
    await vi.waitFor(() => expect(imported).toHaveBeenCalledExactlyOnceWith('target', file, applyInstructions))
  } finally {
    app.unmount()
    host.remove()
    if (originalShowModal) {
      Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal)
    } else {
      Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
    }
    vi.restoreAllMocks()
  }
})
