import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import type { BoardScene } from '../../../shared/boardScene'

type Options = {
  active: Ref<boolean>
  scene: Readonly<Ref<BoardScene>>
  connectElements: (from: string, to: string) => string | undefined
  reverseConnection: (id: string) => string | undefined
  highlightSource: (id?: string) => void
}

export function useBoardConnections({ active, scene, connectElements, reverseConnection, highlightSource }: Options) {
  const sourceId = ref<string>()
  const inspectorId = ref<string>()
  const connectionMessage = ref('')
  const byId = computed(() => new Map(scene.value.map(element => [element.id, element])))
  const sourceElement = computed(() => sourceId.value ? byId.value.get(sourceId.value) : undefined)
  const connectionElement = computed(() => inspectorId.value ? byId.value.get(inspectorId.value) : undefined)

  watch(sourceElement, (element) => {
    if (!element && sourceId.value) {
      sourceId.value = undefined
      highlightSource()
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
    active.value = true
  }

  function leaveConnect() {
    if (active.value) {
      active.value = false
      sourceId.value = undefined
      connectionMessage.value = ''
      highlightSource()
    }
  }

  function pickConnectionEndpoint(id: string) {
    if (!byId.value.has(id)) {
      return
    }

    const source = sourceId.value
    connectionMessage.value = source ? connectElements(source, id) ?? '' : ''
    if (!connectionMessage.value) {
      sourceId.value = id
      highlightSource(id)
    }
  }

  function connectFromPanel(from: string, to: string) {
    connectionMessage.value = connectElements(from, to) ?? 'Connection added.'
  }

  function reverseFromPanel(id: string) {
    connectionMessage.value = reverseConnection(id) ?? 'Connection reversed.'
  }

  return {
    connectionElement, sourceElement, connectionMessage, openInspector, closeInspector, inspectIfOpen,
    startConnecting, leaveConnect, pickConnectionEndpoint, connectFromPanel, reverseFromPanel,
  }
}
