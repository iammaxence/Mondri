import { ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import type { BoardScene, ConnectionDraft, ConnectionSide, RelationshipKind } from '../../../shared/boardScene'

type Port = Readonly<{ id: string; side: ConnectionSide }>

export function useConnectorDraft(
  active: Readonly<Ref<boolean>>,
  scene: Readonly<Ref<BoardScene>>,
  commit: (draft: readonly ConnectionDraft[]) => string | undefined,
  preview: (draft: readonly ConnectionDraft[]) => void,
) {
  const sources = shallowRef<readonly Port[]>([])
  const selectedSource = shallowRef<Port>()
  const links = shallowRef<readonly ConnectionDraft[]>([])
  const relation = ref<RelationshipKind>('precedes')
  const error = ref('')
  const choosingDestinations = ref(false)

  watch(links, preview, { flush: 'sync' })
  watch(active, (enabled) => {
    if (!enabled) {
      reset()
    }
  }, { flush: 'sync' })

  function reset() {
    sources.value = []
    selectedSource.value = undefined
    links.value = []
    relation.value = 'precedes'
    error.value = ''
    choosingDestinations.value = false
  }

  function isSource(id: string, side: ConnectionSide) {
    return sources.value.some(port => port.id === id && port.side === side)
  }

  function pick(id: string, side: ConnectionSide) {
    error.value = ''
    const port = { id, side }
    if (!choosingDestinations.value) {
      if (isSource(id, side)) {
        sources.value = sources.value.filter(source => source.id !== id || source.side !== side)
        links.value = links.value.filter(link => link.fromElementId !== id || link.fromSide !== side)
      } else {
        sources.value = [...sources.value, port]
      }
      return
    }
    const from = selectedSource.value
    if (!from || from.id === id) {
      error.value = 'Choose a destination on another element.'
      return
    }
    const existing = links.value.find(link => link.fromElementId === from.id && link.toElementId === id && link.kind === relation.value)
    if (existing?.fromSide === from.side && existing.toSide === side) {
      links.value = links.value.filter(link => link !== existing)
      return
    }
    links.value = [...links.value.filter(link => link !== existing), {
      fromElementId: from.id, fromSide: from.side, toElementId: id, toSide: side, kind: relation.value,
    }]
  }

  watch(scene, (elements) => {
    if (!active.value) {
      return
    }
    const ids = new Set(elements.map(element => element.id))
    sources.value = sources.value.filter(source => ids.has(source.id))
    links.value = links.value.filter(link => ids.has(link.fromElementId) && ids.has(link.toElementId))
    if (selectedSource.value && !ids.has(selectedSource.value.id)) {
      chooseSources()
    }
  })

  function chooseDestinations() {
    selectedSource.value = sources.value[0]
    choosingDestinations.value = Boolean(selectedSource.value)
    error.value = ''
  }

  function chooseSource(index: number) {
    selectedSource.value = sources.value[index]
    error.value = ''
  }

  function chooseSources() {
    selectedSource.value = undefined
    choosingDestinations.value = false
    error.value = ''
  }

  function confirm() {
    if (!links.value.length) {
      return
    }
    error.value = commit(links.value) ?? ''
    if (!error.value) {
      reset()
    }
  }

  return { sources, selectedSource, links, relation, error, choosingDestinations, isSource, pick, chooseDestinations, chooseSources, chooseSource, confirm }
}
