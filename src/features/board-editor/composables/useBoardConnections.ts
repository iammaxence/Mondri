import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import type { BoardScene, ConnectionSide, ConnectionSides } from '../../../shared/boardScene'

type Options = {
  active: Ref<boolean>
  scene: Readonly<Ref<BoardScene>>
  connectElements: (from: string, to: string, sides?: ConnectionSides) => string | undefined
  reverseConnection: (id: string) => string | undefined
}

export function useBoardConnections({ active, scene, connectElements, reverseConnection }: Options) {
  const source = ref<{ id: string; side: ConnectionSide }>()
  const inspectorId = ref<string>()
  const connectionMessage = ref('')
  const byId = computed(() => new Map(scene.value.map(element => [element.id, element])))
  const sourceElement = computed(() => source.value ? byId.value.get(source.value.id) : undefined)
  const connectionElement = computed(() => inspectorId.value ? byId.value.get(inspectorId.value) : undefined)

  watch(sourceElement, (element) => {
    if (!element) {
      source.value = undefined
      connectionMessage.value = ''
    }
  })
  watch(connectionElement, (element) => {
    if (!element) {
      inspectorId.value = undefined
    }
  })

  function closeInspector() {
    inspectorId.value = undefined
    connectionMessage.value = ''
  }

  function openInspector(id: string) {
    connectionMessage.value = ''
    inspectorId.value = id
  }

  function inspectIfOpen(id: string) {
    if (inspectorId.value && inspectorId.value !== id && byId.value.has(id)) {
      openInspector(id)
    }
  }

  function startConnecting() {
    closeInspector()
    source.value = undefined
    active.value = true
  }

  function leaveConnect() {
    if (active.value) {
      active.value = false
      source.value = undefined
      connectionMessage.value = ''
    }
  }

  function pickConnectionEndpoint(id: string, side: ConnectionSide) {
    if (!byId.value.has(id)) {
      return
    }

    const current = source.value
    if (!current || current.id === id) {
      source.value = { id, side }
      connectionMessage.value = ''
      return
    }

    const error = connectElements(current.id, id, { fromSide: current.side, toSide: side })
    connectionMessage.value = error ?? ''
    if (!error) {
      source.value = undefined
    }
  }

  function connectFromPanel(from: string, to: string) {
    connectionMessage.value = connectElements(from, to) ?? 'Connection added.'
  }

  function reverseFromPanel(id: string) {
    connectionMessage.value = reverseConnection(id) ?? 'Connection reversed.'
  }

  return {
    connectionElement, source, sourceElement, connectionMessage, openInspector, closeInspector, inspectIfOpen,
    startConnecting, leaveConnect, pickConnectionEndpoint, connectFromPanel, reverseFromPanel,
  }
}
