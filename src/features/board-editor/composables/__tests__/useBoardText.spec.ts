import { ref, shallowRef } from 'vue'
import { expect, it, vi } from 'vitest'
import type { BoardText, TextStyle } from '../../../../shared/boardScene'
import { useBoardText } from '../useBoardText'

it('should retain the draft when the canvas rejects text that overflows its frame', () => {
  // Given
  const original: BoardText = {
    id: 'label', kind: 'text', x: 10, y: 10, width: 100, height: 20, text: 'Title',
    fontSize: 16, alignment: 'left', frameId: 'frame',
  }
  const active = ref(false)
  const setTextVisible = vi.fn()
  const editor = useBoardText({
    active, style: ref<TextStyle>({ fontSize: 16, alignment: 'left' }), selectedText: shallowRef(original),
    saveText: vi.fn(() => false), setTextVisible,
  })
  editor.openText(original)
  editor.textValue.value = 'A much longer title'

  // When
  const saved = editor.finishText()

  // Then
  expect(saved).toBe(false)
  expect(active.value).toBe(true)
  expect(editor.textOverflow.value).toBe(true)
  expect(editor.textValue.value).toBe('A much longer title')
  expect(setTextVisible).toHaveBeenCalledExactlyOnceWith(original.id, false)
})
