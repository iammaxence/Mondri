import { describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import App from '../App.vue'
import { stubCanvasResizeObserver } from '../../../tests/fixtures/boardCanvas'

vi.mock('konva', async () => (await import('../../../tests/fixtures/boardCanvas')).konvaMock)

describe('Mondri app shell', () => {
  it('should render the app heading and board canvas when a saved workspace loads', async () => {
    // Given
    const resizeObserver = stubCanvasResizeObserver()
    const board = { id: 'api', workspaceId: 'project', name: 'API', instructions: '' }
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json([{ id: 'project', name: 'Project', brief: '', boards: [board] }]))
      .mockResolvedValueOnce(Response.json({ ...board, revision: 0, scene: [] })))
    const container = document.createElement('div')
    const app = createApp(App)
    app.mount(container)

    try {
      // Then
      await vi.waitFor(() => {
        expect(container.querySelector('header h1')?.textContent).toBe('Mondri')
        expect(container.querySelector('main [aria-label="Board canvas"] canvas')).not.toBeNull()
        expect(container.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('API')
      })
    } finally {
      app.unmount()
      localStorage.clear()
      resizeObserver.restore()
    }
  })
})
