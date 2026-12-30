import { ref } from 'vue'
import { expect, it, vi } from 'vitest'
import type { BoardShape } from '../../../../shared/boardScene'
import { useBoardConnections } from '../useBoardConnections'

it('should keep the current source when the next connection is rejected', () => {
  // Given
  const scene = ref<BoardShape[]>(['a', 'b', 'c'].map(id =>
    ({ id, kind: 'rectangle', x: 0, y: 0, width: 40, height: 40 })))
  const highlightSource = vi.fn()
  const connectElements = vi.fn((_: string, to: string) => to === 'b' ? 'These elements already have this connection.' : undefined)
  const connections = useBoardConnections({
    active: ref(false), scene, connectElements, reverseConnection: vi.fn(), highlightSource,
  })
  connections.startConnecting()
  connections.pickConnectionEndpoint('a')

  // When
  connections.pickConnectionEndpoint('b')
  const message = connections.connectionMessage.value
  connections.pickConnectionEndpoint('c')

  // Then
  expect(message).toMatch(/already have this connection/)
  expect(connectElements.mock.calls).toEqual([['a', 'b'], ['a', 'c']])
  expect(highlightSource.mock.calls).toEqual([['a'], ['c']])
  expect(connections.sourceElement.value?.id).toBe('c')
})
