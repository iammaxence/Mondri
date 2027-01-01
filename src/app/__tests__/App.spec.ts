import { describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import App from '../App.vue'
import { sendPointer, stubCanvasResizeObserver, stubPointerCapture } from '../../../tests/fixtures/boardCanvas'
import type { BoardScene } from '../../shared/boardScene'

vi.mock('konva', async () => (await import('../../../tests/fixtures/boardCanvas')).konvaMock)

function stubBoardResponses(...responses: Response[]) {
  const fetch = vi.fn(async (path: string, options: RequestInit) => {
    if (path === '/api/board-ids') {
      const { count } = JSON.parse(String(options.body))
      return Response.json({ ids: Array.from({ length: count }, () => crypto.randomUUID()) })
    }
    return responses.shift()
  })
  vi.stubGlobal('fetch', fetch)
}

describe('Mondri app shell', () => {
  it('should reveal an empty workspace when it is opened from the finder', async () => {
    // Given
    stubBoardResponses(Response.json([{ id: 'empty', name: 'Empty project', brief: '', boards: [] }]))
    const prototype = HTMLDialogElement.prototype
    const showModal = Object.getOwnPropertyDescriptor(prototype, 'showModal')
    const close = Object.getOwnPropertyDescriptor(prototype, 'close')
    Object.defineProperties(prototype, {
      showModal: { configurable: true, value: vi.fn() },
      close: { configurable: true, value: vi.fn() },
    })
    const container = document.createElement('div')
    const app = createApp(App)
    app.mount(container)

    try {
      await vi.waitFor(() => expect(container.querySelector('[aria-label="Toggle sidebar"]')).not.toBeNull())
      container.querySelector<HTMLButtonElement>('[aria-label="Toggle sidebar"]')!.click()
      await vi.waitFor(() => expect(container.querySelector('nav[aria-label="Workspaces"]')).toBeNull())

      // When
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', altKey: true, shiftKey: true }))
      await vi.waitFor(() => expect(container.querySelector('dialog [role="option"]')).not.toBeNull())
      container.querySelector<HTMLButtonElement>('dialog [role="option"]')!.click()

      // Then
      await vi.waitFor(() => {
        expect(container.querySelector('dialog')).toBeNull()
        expect(container.querySelector('nav[aria-label="Workspaces"]')?.textContent).toContain('Empty project')
      })
    } finally {
      app.unmount()
      for (const [method, descriptor] of Object.entries({ showModal, close })) {
        if (descriptor) {
          Object.defineProperty(prototype, method, descriptor)
        } else {
          Reflect.deleteProperty(prototype, method)
        }
      }
      vi.unstubAllGlobals()
    }
  })

  it('should render the app heading and board canvas when a saved workspace loads', async () => {
    // Given
    const resizeObserver = stubCanvasResizeObserver()
    const board = { id: 'api', workspaceId: 'project', name: 'API', instructions: '' }
    stubBoardResponses(
      Response.json([{ id: 'project', name: 'Project', brief: '', boards: [board] }]),
      Response.json({ ...board, revision: 0, scene: [] }),
    )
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
    stubBoardResponses(
      Response.json([
        { id: 'project', name: 'Project', brief: '', boards: [first] },
        { id: 'design', name: 'Design', brief: '', boards: [second], pigments: ['yellow', 'red'] },
      ]),
      Response.json({ ...first, revision: 0, scene: [] }),
      Response.json({ ...second, revision: 0, scene: [] }),
    )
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

  it('should save undo to the originating board when returning after a board switch', async () => {
    // Given
    const resizeObserver = stubCanvasResizeObserver()
    const first = { id: 'api', workspaceId: 'project', name: 'API', instructions: '' }
    const second = { id: 'layout', workspaceId: 'project', name: 'Layout', instructions: '' }
    let scene: BoardScene = []
    let revision = 0
    const fetchWorkspace = vi.fn(async (path: string, options: RequestInit) => {
      if (path === '/api/board-ids') {
        const { count } = JSON.parse(String(options.body))
        return Response.json({ ids: Array.from({ length: count }, () => crypto.randomUUID()) })
      }
      if (path === '/api/workspaces') {
        return Response.json([{ id: 'project', name: 'Project', brief: '', boards: [first, second] }])
      }
      if (path === '/api/boards/api/scene' && options.method === 'PUT') {
        const draft = JSON.parse(String(options.body))
        expect(draft.revision).toBe(revision)
        scene = draft.scene
        return Response.json({ revision: ++revision })
      }
      return Response.json(path === '/api/boards/api'
        ? { ...first, revision, scene }
        : { ...second, revision: 0, scene: [] })
    })
    vi.stubGlobal('fetch', fetchWorkspace)
    const container = document.createElement('div')
    document.body.append(container)
    const app = createApp(App)
    app.mount(container)
    const canvas = () => container.querySelector<HTMLElement>('[aria-label="Board canvas"]')!
    const activeName = () => container.querySelector('[aria-current="page"]')?.textContent?.trim()
    const undo = () => canvas().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ctrlKey: true, key: 'z' }))

    try {
      await vi.waitFor(() => expect(activeName()).toBe('API'))
      stubPointerCapture(canvas())
      container.querySelector<HTMLButtonElement>('[aria-label="Pencil"]')!.click()
      sendPointer(canvas(), 'pointerdown', 70, 50)
      sendPointer(canvas(), 'pointerup', 120, 45)
      await vi.waitFor(() => expect(scene).toHaveLength(1))

      // When
      canvas().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight', altKey: true, shiftKey: true }))
      await vi.waitFor(() => expect(activeName()).toBe('Layout'))
      undo()
      canvas().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowLeft', altKey: true, shiftKey: true }))
      await vi.waitFor(() => expect(activeName()).toBe('API'))
      undo()

      // Then
      await vi.waitFor(() => expect(scene).toEqual([]))
      expect(fetchWorkspace.mock.calls.filter(([, options]) => options.method === 'PUT').map(([path]) => path))
        .toEqual(['/api/boards/api/scene', '/api/boards/api/scene'])
      expect(revision).toBe(2)
    } finally {
      app.unmount()
      container.remove()
      localStorage.clear()
      resizeObserver.restore()
    }
  })
})
