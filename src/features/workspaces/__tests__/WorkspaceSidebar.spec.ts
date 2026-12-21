import { describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import WorkspaceSidebar from '../WorkspaceSidebar.vue'

const alphaBoard = { id: 'one', workspaceId: 'alpha', name: 'Diagram', instructions: '' }
const betaBoard = { id: 'two', workspaceId: 'beta', name: 'Roadmap', instructions: '' }
const workspaces = [
  { id: 'alpha', name: 'Alpha', brief: '', boards: [alphaBoard] },
  { id: 'beta', name: 'Beta', brief: '', boards: [betaBoard] },
]

function mountSidebar() {
  const container = document.createElement('div')
  const board = vi.fn()
  const newBoard = vi.fn()
  const app = createApp(WorkspaceSidebar, {
    workspaces, workspaceId: 'alpha', boardId: alphaBoard.id, onBoard: board, onNewBoard: newBoard,
  })
  app.mount(container)
  return { container, board, newBoard, unmount: () => app.unmount() }
}

describe('WorkspaceSidebar', () => {
  it('should reveal another board list without changing the open board when a workspace is expanded', async () => {
    // Given
    const { container, board, unmount } = mountSidebar()
    const beta = container.querySelectorAll<HTMLButtonElement>('.workspace-row')[1]!

    try {
      // When
      beta.click()
      await nextTick()

      // Then
      expect(beta.getAttribute('aria-expanded')).toBe('true')
      expect(container.querySelector('[aria-label="Boards in Alpha"]')).not.toBeNull()
      expect(container.querySelector('[aria-label="Boards in Beta"]')).not.toBeNull()
      expect(container.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Diagram')
      expect(board).not.toHaveBeenCalled()
    } finally {
      unmount()
    }
  })

  it('should hide a workspace board list when its expanded row is clicked', async () => {
    // Given
    const { container, unmount } = mountSidebar()
    const alpha = container.querySelector<HTMLButtonElement>('.workspace-row')!

    try {
      // When
      alpha.click()
      await nextTick()

      // Then
      expect(alpha.getAttribute('aria-expanded')).toBe('false')
      expect(container.querySelector('[aria-label="Boards in Alpha"]')).toBeNull()
    } finally {
      unmount()
    }
  })

  it('should target the expanded workspace when its Add board button is clicked', async () => {
    // Given
    const { container, newBoard, unmount } = mountSidebar()
    container.querySelectorAll<HTMLButtonElement>('.workspace-row')[1]!.click()
    await nextTick()

    try {
      // When
      container.querySelector<HTMLButtonElement>('[aria-label="Add board to Beta"]')!.click()

      // Then
      expect(newBoard).toHaveBeenCalledExactlyOnceWith('beta')
    } finally {
      unmount()
    }
  })
})
