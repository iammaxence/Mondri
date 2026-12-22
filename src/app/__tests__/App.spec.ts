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

  it('should update the same banner and scoped pigments when switching workspaces', async () => {
    // Given
    const resizeObserver = stubCanvasResizeObserver()
    const first = { id: 'api', workspaceId: 'project', name: 'API', instructions: '' }
    const second = { id: 'layout', workspaceId: 'design', name: 'Layout', instructions: '' }
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json([
        { id: 'project', name: 'Project', brief: '', boards: [first] },
        { id: 'design', name: 'Design', brief: '', boards: [second], pigments: ['yellow', 'red'] },
      ]))
      .mockResolvedValueOnce(Response.json({ ...first, revision: 0, scene: [] }))
      .mockResolvedValueOnce(Response.json({ ...second, revision: 0, scene: [] })))
    const container = document.createElement('div')
    const app = createApp(App)
    app.mount(container)

    try {
      await vi.waitFor(() => {
        expect(container.querySelector('.workspace-pigment')?.getAttribute('aria-label')).toBe('Edit Liquid Identity for Project')
      })
      const banner = container.querySelector('.workspace-pigment')
      const shell = container.querySelector<HTMLElement>('.app-shell')!
      expect(shell.style.getPropertyValue('--workspace-pigment-primary')).toBe('var(--color-brand-blue)')

      // When
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, shiftKey: true }))

      // Then
      await vi.waitFor(() => {
        expect(container.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Layout')
        expect(container.querySelector('.app-shell')).toBe(shell)
        expect(container.querySelector('.workspace-pigment')).toBe(banner)
        expect(banner?.getAttribute('aria-label')).toBe('Edit Liquid Identity for Design')
        expect(shell.style.getPropertyValue('--workspace-pigment-primary')).toBe('var(--color-brand-yellow)')
      })
    } finally {
      app.unmount()
      localStorage.clear()
      resizeObserver.restore()
    }
  })

})
