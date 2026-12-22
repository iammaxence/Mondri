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
  const requestDelete = vi.fn()
  const renameEntry = vi.fn().mockResolvedValue(true)
  const app = createApp(WorkspaceSidebar, {
    workspaces, renameEntry, workspaceId: 'alpha', boardId: alphaBoard.id, onBoard: board, onNewBoard: newBoard, onRequestDelete: requestDelete,
  })
  app.mount(container)
  return { container, board, newBoard, requestDelete, renameEntry, unmount: () => app.unmount() }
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

describe('Sidebar deletion', () => {
  it('should request deletion for the named workspace when its bin is clicked', () => {
    // Given
    const { container, requestDelete, unmount } = mountSidebar()

    try {
      // When
      container.querySelector<HTMLButtonElement>('[aria-label="Delete workspace Beta"]')!.click()

      // Then
      expect(requestDelete).toHaveBeenCalledExactlyOnceWith({ kind: 'workspace', entry: workspaces[1] })
    } finally {
      unmount()
    }
  })

  it('should request deletion without opening the board when its bin is clicked', () => {
    // Given
    const { container, board, requestDelete, unmount } = mountSidebar()

    try {
      // When
      container.querySelector<HTMLButtonElement>('[aria-label="Delete board Diagram"]')!.click()

      // Then
      expect(requestDelete).toHaveBeenCalledExactlyOnceWith({ kind: 'board', entry: alphaBoard })
      expect(board).not.toHaveBeenCalled()
    } finally {
      unmount()
    }
  })
})

describe('Sidebar renaming', () => {
  it('should open the workspace name editor when the workspace row is double-clicked', async () => {
    // Given
    const { container, unmount } = mountSidebar()

    try {
      // When
      container.querySelector('.workspace-row')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      await nextTick()

      // Then
      expect(container.querySelector<HTMLInputElement>('[aria-label="Workspace name"]')?.value).toBe('Alpha')
      expect(container.querySelector('[aria-label="Boards in Alpha"]')).not.toBeNull()
    } finally {
      unmount()
    }
  })

  it('should send the edited board name when the inline form is submitted', async () => {
    // Given
    const { container, renameEntry, board, unmount } = mountSidebar()
    container.querySelector('[aria-current="page"]')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await nextTick()
    const field = container.querySelector<HTMLInputElement>('[aria-label="Board name"]')!
    field.value = '  Data flow  '
    field.dispatchEvent(new Event('input', { bubbles: true }))

    try {
      // When
      field.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))

      // Then
      expect(renameEntry).toHaveBeenCalledExactlyOnceWith({ kind: 'board', entry: alphaBoard }, 'Data flow')
      expect(board).not.toHaveBeenCalled()
    } finally {
      unmount()
    }
  })

  it('should save the new workspace name when a different control is clicked', async () => {
    // Given
    const { container, renameEntry, unmount } = mountSidebar()
    const outside = document.createElement('button')
    document.body.append(container, outside)
    container.querySelector('.workspace-row')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await nextTick()
    const field = container.querySelector<HTMLInputElement>('[aria-label="Workspace name"]')!
    field.value = 'Platform'
    field.dispatchEvent(new Event('input', { bubbles: true }))

    try {
      // When
      outside.focus()
      outside.click()
      await nextTick()

      // Then
      expect(renameEntry).toHaveBeenCalledExactlyOnceWith({ kind: 'workspace', entry: workspaces[0] }, 'Platform')
      expect(document.activeElement).toBe(outside)
    } finally {
      unmount()
      container.remove()
      outside.remove()
    }
  })

  it('should keep the original name when Escape cancels the edit', async () => {
    // Given
    const { container, renameEntry, unmount } = mountSidebar()
    container.querySelector('.workspace-row')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await nextTick()
    const field = container.querySelector<HTMLInputElement>('[aria-label="Workspace name"]')!
    field.value = 'Discarded'
    field.dispatchEvent(new Event('input', { bubbles: true }))

    try {
      // When
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await nextTick()

      // Then
      expect(container.querySelector('.workspace-row')?.textContent?.trim()).toBe('Alpha')
      expect(renameEntry).not.toHaveBeenCalled()
    } finally {
      unmount()
    }
  })
})
