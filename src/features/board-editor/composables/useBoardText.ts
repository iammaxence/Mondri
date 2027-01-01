import { computed, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import type { BoardText, Point, TextStyle } from '../../../shared/boardScene'
import { createBoardText } from '../domain/boardText'

type Options = {
  active: Ref<boolean>
  style: Ref<TextStyle>
  selectedText: Readonly<Ref<BoardText | undefined>>
  saveText: (element: BoardText) => boolean | undefined
  setTextVisible: (id: string, visible: boolean) => void
  newId?: () => string | undefined
}

export function useBoardText({ active, style, selectedText, saveText, setTextVisible, newId = () => crypto.randomUUID() }: Options) {
  const textDraft = shallowRef<BoardText>()
  const textValue = ref('')
  const textOverflow = ref(false)

  watch(() => selectedText.value?.id, () => {
    if (!textDraft.value) {
      textOverflow.value = false
    }
  })

  const toolbarTextStyle = computed({
    get: () => selectedText.value
      ? { fontSize: selectedText.value.fontSize, alignment: selectedText.value.alignment }
      : style.value,
    set: (format: TextStyle) => {
      const text = selectedText.value
      if (!text) {
        style.value = format
      } else if (text.fontSize !== format.fontSize || text.alignment !== format.alignment) {
        textOverflow.value = saveText({ ...text, ...format }) === false
      }
    },
  })

  function openText(element: BoardText) {
    textOverflow.value = false
    active.value = true
    style.value = { fontSize: element.fontSize, alignment: element.alignment }
    textValue.value = element.text
    textDraft.value = element
    if (element.text) {
      setTextVisible(element.id, false)
    }
  }

  function startText(position: Point, availableWidth: number) {
    const id = newId()
    if (id) {
      openText(createBoardText(id, position, style.value, availableWidth))
    }
  }

  function finishText(save = true) {
    const draft = textDraft.value
    if (draft) {
      const { fontSize, alignment } = style.value
      const text = textValue.value
      const changed = text !== draft.text || fontSize !== draft.fontSize || alignment !== draft.alignment
      if (save && text.trim() && changed && saveText({ ...draft, text, fontSize, alignment }) === false) {
        textOverflow.value = true
        return false
      }
      if (draft.text) {
        setTextVisible(draft.id, true)
      }
    }
    textOverflow.value = false
    textDraft.value = undefined
    active.value = false
    return true
  }

  return { textDraft, textValue, textOverflow, toolbarTextStyle, openText, startText, finishText }
}
