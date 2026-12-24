import { shallowRef } from 'vue'
import { expect, it, vi } from 'vitest'
import type { BoardFrame, BoardScene, BoardShape } from '../../../../shared/boardScene'
import { useBoardFrames } from '../useBoardFrames'

it('should commit a preset frame with enclosed elements when a placement point is chosen', () => {
  // Given
  const element: BoardShape = { id: 'rect', kind: 'rectangle', x: 40, y: 40, width: 60, height: 40 }
  const onPlace = vi.fn<(frame: BoardFrame, scene: BoardScene) => void>()
  const frames = useBoardFrames({
    scene: shallowRef([element]), selected: shallowRef([]), commit: vi.fn(),
    onLinkChange: vi.fn(), onPlace, onBackgroundChange: vi.fn(),
  })
  frames.prepareFrame('slide-wide')

  // When
  const placed = frames.placePresetFrame({ x: 10, y: 20 })

  // Then
  expect(placed).toBe(true)
  const [frame, scene] = onPlace.mock.calls[0]!
  expect(frame).toMatchObject({ kind: 'frame', x: 10, y: 20, width: 1280, height: 720 })
  expect(scene).toEqual([{ ...element, name: 'Rectangle 1', frameId: frame.id }, frame])
  expect(frames.isPlacingFrame.value).toBe(false)
})
