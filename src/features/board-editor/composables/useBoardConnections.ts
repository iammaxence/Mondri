import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import type { BoardScene, ConnectionSides } from '../../../shared/boardScene'

type Options = {
  active: Ref<boolean>
  scene: Readonly<Ref<BoardScene>>
  connectElements: (from: string, to: string, sides?: ConnectionSides) => string | undefined
  reverseConnection: (id: string) => string | undefined
}

export function useBoardConnections({ active, scene, connectElements, reverseConnection }: Options) {
  const inspectorId = ref<string>()
  const connectionMessage = ref('')
  const byId = computed(() => new Map(scene.value.map(element => [element.id, element])))
  const connectionElement = computed(() => inspectorId.value ? byId.value.get(inspectorId.value) : undefined)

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
      connectionMessage.value = ''
    }
  }

  function connectFromPanel(from: string, to: string) {
    connectionMessage.value = connectElements(from, to) ?? 'Connection added.'
  }

  function reverseFromPanel(id: string) {
    connectionMessage.value = reverseConnection(id) ?? 'Connection reversed.'
  }

  return {
    connectionElement, connectionMessage, openInspector, closeInspector, inspectIfOpen,
    startConnecting, leaveConnect, connectFromPanel, reverseFromPanel,
  }
}
