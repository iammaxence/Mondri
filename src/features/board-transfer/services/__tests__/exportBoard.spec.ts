import { strFromU8, unzipSync } from 'fflate'
import { expect, it, onTestFinished, vi } from 'vitest'
import { exportBoardArchive } from '../exportBoard'
import type { BoardArchive } from '../../../../shared/boardArchive'

it('should retain the full scene and write compact semantic context when a board is exported', async () => {
  // Given
  const board = {
    id: 'board', name: 'Checkout', instructions: 'Keep writes idempotent.', importedInstructions: ['Archived note.'],
    scene: [
      { id: 'api', name: 'Checkout API', kind: 'rectangle', x: 10, y: 30, width: 144, height: 96, rotation: 30 },
      { id: 'db', name: 'Database', kind: 'rectangle', x: 240, y: 30, width: 144, height: 96 },
    ],
    relationships: [{ id: 'edge', kind: 'writes', fromElementId: 'api', toElementId: 'db', fromSide: 'right', toSide: 'left' }],
  } as const

  // When
  const archive = await exportBoardArchive(board, 'Order handling', () => Promise.resolve(new Blob(['preview'], { type: 'image/png' })))
  const files = unzipSync(new Uint8Array(await archive.arrayBuffer()))
  const manifest: BoardArchive = JSON.parse(strFromU8(files['board.json']!))

  // Then
  expect(manifest.elements[0]).toMatchObject({ position: { x: 10, y: 30 }, size: { width: 144, height: 96 }, rotation: 30 })
  expect(manifest.connectors[0]?.connections[0]).toMatchObject({
    from: { elementId: 'api', side: 'right' }, to: { elementId: 'db', side: 'left' }, relation: 'writes',
  })
  expect(strFromU8(files['context.md']!)).toContain('Checkout API → writes → E2 Database')
  expect(manifest.board.importedInstructions).toEqual(['Archived note.'])
  expect(strFromU8(files['context.md']!)).not.toContain('Archived note.')
  expect(strFromU8(files['preview.png']!)).toBe('preview')
})

it.each([[16_385, 1], [8001, 8000]])('should reject a referenced image of size %i × %i before rendering', async (width, height) => {
  // Given
  const image = new Blob(['image'], { type: 'image/png' })
  const close = vi.fn()
  const preview = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => image })))
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width, height, close })))
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  // When
  const exporting = exportBoardArchive({
    id: 'board', name: 'Image board', instructions: '',
    scene: [{ id: 'image', kind: 'image', x: 0, y: 0, width: 10, height: 10, assetId: 'asset' }],
  }, '', preview)

  // Then
  await expect(exporting).rejects.toThrow('image whose dimensions exceed the archive limit')
  expect(close).toHaveBeenCalledOnce()
  expect(preview).not.toHaveBeenCalled()
})
