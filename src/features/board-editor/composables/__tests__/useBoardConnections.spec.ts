import { ref } from 'vue'
import { expect, it, vi } from 'vitest'
import type { BoardShape } from '../../../../shared/boardScene'
import { useBoardConnections } from '../useBoardConnections'

it('should report the validation message when a panel connection is rejected', () => {
  // Given
  const scene = ref<BoardShape[]>(['a', 'b', 'c'].map(id =>
    ({ id, kind: 'rectangle', x: 0, y: 0, width: 40, height: 40 })))
  const connectElements = vi.fn((_: string, to: string) => to === 'b' ? 'These elements already have this connection.' : undefined)
  const connections = useBoardConnections({
    active: ref(false), scene, connectElements, reverseConnection: vi.fn(),
  })
  // When
  connections.connectFromPanel('a', 'b')

  // Then
  expect(connections.connectionMessage.value).toMatch(/already have this connection/)
  expect(connectElements).toHaveBeenCalledExactlyOnceWith('a', 'b')
})
