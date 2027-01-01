<script setup lang="ts">
import Konva from 'konva'
import { computed, nextTick, ref, onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import BoardConnectionsPanel from './BoardConnectionsPanel.vue'
import BoardElementInspector from './BoardElementInspector.vue'
import BoardElementMetadata from './BoardElementMetadata.vue'
import BoardGroupsPanel from './BoardGroupsPanel.vue'
import BoardMinimap from './BoardMinimap.vue'
import BoardTextInput from './BoardTextInput.vue'
import BoardZoom from './BoardZoom.vue'
import { boardPointAt } from '../domain/viewportGeometry'
import BoardToolbar from './BoardToolbar.vue'
import ShapeContextMenu from './ShapeContextMenu.vue'
import StackingTargetPicker from './StackingTargetPicker.vue'
import { stackingTargets } from '../domain/boardStacking'
import type { RelativeStacking, StackingTarget } from '../domain/boardStacking'
import { intersectsBounds } from '../domain/boardSelection'
import { useBoardConnections } from '../composables/useBoardConnections'
import { useConnectorDraft } from '../composables/useConnectorDraft'
import { useBoardIds } from '../composables/useBoardIds'
import { useBoardText } from '../composables/useBoardText'
import { useBoardShapes } from '../composables/useBoardShapes'
import { emptyBoardHistory } from '../domain/boardHistory'
import type { BoardHistory } from '../domain/boardHistory'
import { defaultTextStyle } from '../domain/boardText'
import { defaultPencilStyle } from '../domain/pencil'
import { useBoardPencil } from '../composables/useBoardPencil'
import { useBoardViewport } from '../composables/useBoardViewport'
import type { Point, ShapeKind } from '../domain/shapes'
import type { ElementMetadata } from '../../../shared/elementMetadata'
import type { BoardGroup, BoardRelationship, BoardScene, BoardText, FramePreset, PencilStyle, TextStyle } from '../../../shared/boardScene'
import { relationshipKinds } from '../../../shared/boardScene'
import { importBoardImage } from '../services/boardImages'
import { observeConnectorStyle } from '../renderers/connectorStyle'

const props = withDefaults(defineProps<{
  initialShapes?: BoardScene
  initialRelationships?: readonly BoardRelationship[]
  initialGroups?: readonly BoardGroup[]
  initialHistory?: BoardHistory
  groupsOpen?: boolean
  initialOffset?: Point
  initialZoom?: number
  reserveIds?: (count: number) => Promise<readonly string[]>
}>(), {
  initialShapes: () => [],
  initialGroups: () => [],
  initialRelationships: () => [],
  initialHistory: () => emptyBoardHistory,
  initialOffset: () => ({ x: 0, y: 0 }),
  initialZoom: 1,
  reserveIds: undefined,
})
const pencilStyle = defineModel<PencilStyle>('pencilStyle', { default: () => defaultPencilStyle })
const textStyle = defineModel<TextStyle>('textStyle', { default: () => defaultTextStyle })
const isText = ref(false)
const isPencil = ref(false)
const isConnecting = ref(false)
const emit = defineEmits<{
  edit: [scene: BoardScene, groups: readonly BoardGroup[], relationships: readonly BoardRelationship[]]
  historyChange: [history: BoardHistory]
  closeGroups: []
  viewportMove: [offset: Point]
  viewportZoom: [zoom: number]
}>()
const editor = useTemplateRef<HTMLDivElement>('editor')
const toolbar = useTemplateRef<InstanceType<typeof BoardToolbar>>('toolbar')
const inspector = useTemplateRef<InstanceType<typeof BoardElementInspector>>('inspector')
const host = useTemplateRef<HTMLDivElement>('host')
const stackPicker = useTemplateRef<InstanceType<typeof StackingTargetPicker>>('stackPicker')
const pendingStacking = shallowRef<{ direction: RelativeStacking; offset: Point }>()
const viewportSize = shallowRef({ width: 0, height: 0 })
const fusionMessage = ref('')
const imageImporting = ref(false)
const imageMessage = ref('')
const imageImportLifetime = new AbortController()
const { take: takeIds, refill: reserveIds, message: idMessage } = useBoardIds(props.reserveIds)
const newId = () => takeIds(1)?.[0]
const {
  offset, setOffset, zoom, setZoom, isPanning, isDragging, attachViewport, leavePan, startDrag, moveDrag, stopDrag, scroll,
} = useBoardViewport(props.initialOffset, (offset) => {
  closeShapeMenu()
  emit('viewportMove', offset)
}, { initial: props.initialZoom, onChange: value => emit('viewportZoom', value) })
const {
  scene,
  relationships,
  contextElementId,
  connectElements,
  connectBatch,
  previewConnections,
  setConnectorStyle,
  disposeConnectors,
  getConnectionAnchors,
  reverseConnection,
  labelConnection,
  removeConnection,
  groups,
  selectedIds,
  looseSelection,
  renameElement,
  saveElementDetails,
  setElementNameVisibility,
  setShapeStyle,
  renameGroup,
  addSelectionToGroup,
  canAddToGroup,
  removeGroupMember,
  reveal,
  previewStackingTarget,
  changeStacking,
  restoreHistory,
  selectedText,
  isPlacingShape,
  isPlacingFrame,
  selectedFrame,
  canUnlinkFrame,
  linkTarget,
  linkFrame,
  unlinkFrame,
  setFrameBackground,
  prepareFrame,
  prepareShape,
  cancelShapePlacement,
  attachShapes,
  addStroke,
  addImage,
  saveText,
  setTextVisible,
  clearSelection,
  cancelMarquee,
  duplicateSelection,
  deleteSelection,
  selectionSize,
  grouping,
  groupSelection,
  selectedGroupId,
  fuseGroupById,
  addToGroup,
  ungroupSelection,
  openSelectionMenu,
  closeShapeMenu,
  shapeMenuPosition,
} = useBoardShapes(
  props.initialShapes,
  computed(() => isPanning.value || isPencil.value || isText.value || isConnecting.value),
  (scene, groups, links) => emit('edit', scene, groups, links),
  props.initialGroups,
  { initial: props.initialHistory, onChange: history => emit('historyChange', history) },
  props.initialRelationships,
  takeIds,
)
const {
  textDraft, textValue, textOverflow, toolbarTextStyle, openText, startText, finishText,
} = useBoardText({ active: isText, style: textStyle, selectedText, saveText, setTextVisible, newId })
const {
  connectionElement, connectionMessage, openInspector, closeInspector, inspectIfOpen, startConnecting,
  leaveConnect, connectFromPanel, reverseFromPanel,
} = useBoardConnections({
  active: isConnecting,
  scene,
  connectElements,
  reverseConnection,
})
const {
  sources, selectedSource, links, relation, error: connectorError, choosingDestinations,
  isSource, pick: pickConnectorPort, chooseDestinations, chooseSources, chooseSource, confirm: confirmConnector,
} = useConnectorDraft(isConnecting, scene, connectBatch, previewConnections)
const sourceNames = computed(() => new Map(scene.value.map(element => [element.id, element.name ?? element.kind])))
const connectionAnchors = computed(() => isConnecting.value ? getConnectionAnchors() : [])
const visibleConnectionDots = computed(() => connectionAnchors.value.flatMap(anchor => {
  const { point, direction } = anchor
  const dotOffset = 8
  const x = point.x * zoom.value + offset.value.x + direction.x * dotOffset
  const y = point.y * zoom.value + offset.value.y + direction.y * dotOffset
  return x >= 0 && x <= viewportSize.value.width && y >= 0 && y <= viewportSize.value.height
    ? [{ ...anchor, x, y }] : []
}))
const pencil = useBoardPencil(pencilStyle, offset, zoom, addStroke, newId)
let stage: Konva.Stage | undefined
let observer: ResizeObserver | undefined
let stopConnectorStyle: (() => void) | undefined

function focusCanvas() {
  host.value?.focus({ preventScroll: true })
}

function leavePencil() {
  pencil.cancel()
  isPencil.value = false
}

function chooseText() {
  leaveConnect()
  leavePencil()
  leavePan()
  cancelShapePlacement()
  isText.value = true
}

function openTextEditor(element: BoardText) {
  chooseText()
  openText(element)
}

function commitText() {
  if (finishText()) {
    focusCanvas()
  }
}

function cancelText() {
  finishText(false)
  focusCanvas()
}

function chooseConnect() {
  if (!chooseSelect()) {
    return
  }
  closeShapeMenu()
  startConnecting()
  focusCanvas()
}

const inspectorTab = ref<'details' | 'connections'>('details')

function openElementInspector(tab: 'details' | 'connections', id = contextElementId.value) {
  closeShapeMenu()
  if (id) {
    inspectorTab.value = tab
    openInspector(id)
    void nextTick(() => inspector.value?.focus())
  }
}

function saveInspectedDetails(name: string, metadata: ElementMetadata) {
  const element = connectionElement.value
  if (element) {
    saveElementDetails(element.id, name, metadata)
  }
}

function closeElementInspector() {
  closeInspector()
  void nextTick(focusCanvas)
}

function revealConnection(id: string) {
  revealFromGroups([id], id)
}

function handleBoardClick(event: MouseEvent) {
  if (event.button !== 0 || !host.value || !isText.value || textDraft.value) {
    return
  }

  const { left, top } = host.value.getBoundingClientRect()
  const position = { x: event.clientX - left, y: event.clientY - top }
  const id = stage?.getIntersection(position)?.id()
  const existing = scene.value.find(item => item.id === id)
  if (existing?.kind === 'text') {
    openTextEditor(existing)
  } else {
    startText(boardPointAt(position, offset.value, zoom.value), (viewportSize.value.width - position.x) / zoom.value)
  }
}

function finishTextOnOutsideClick(event: PointerEvent) {
  if (!textDraft.value || !(event.target instanceof Element)) {
    return
  }

  const control = event.target.closest('.board-text-input, .board-toolbar, .shape-picker')
  if (!control || !editor.value?.contains(control)) {
    finishText()
  }
}

function choosePencil() {
  if (!finishText()) {
    return
  }
  leavePan()
  leaveConnect()
  cancelShapePlacement()
  isPencil.value = true
}

function chooseSelect() {
  if (!finishText()) {
    return false
  }
  leavePencil()
  leavePan()
  leaveConnect()
  cancelShapePlacement()
  return true
}

function choosePan() {
  if (!finishText()) {
    return
  }
  leavePencil()
  leaveConnect()
  isPanning.value = true
  focusCanvas()
}

function handleCanvasPointerdown(event: PointerEvent) {
  if (event.button !== 0) {
    return
  }

  focusCanvas()
  fusionMessage.value = ''
  imageMessage.value = ''
  if (isPencil.value) {
    pencil.begin(event)
  } else if (selectedText.value) {
    void toolbar.value?.showTextSettings()
  } else {
    startDrag(event)
  }
}

function movePointer(event: PointerEvent) {
  if (isPencil.value) {
    pencil.move(event)
  } else {
    moveDrag(event)
  }
}

function finishPointer(event: PointerEvent) {
  if (isPencil.value) {
    pencil.finish(event)
  } else {
    stopDrag(event)
  }
}

function cancelPointer(event: PointerEvent) {
  pencil.cancel(event)
  cancelMarquee(event)
  stopDrag(event)
}

function handleScroll(event: WheelEvent, anchor?: Point) {
  if (pencil.drawing()) {
    if (!event.metaKey && !event.altKey && !event.shiftKey) {
      event.preventDefault()
    }
    return
  }

  scroll(event, anchor)
}

const viewportCenter = computed(() => ({
  x: viewportSize.value.width / 2,
  y: viewportSize.value.height / 2,
}))

async function loadImage(file: File) {
  if (imageImporting.value || !chooseSelect()) {
    return
  }
  closeShapeMenu()
  focusCanvas()
  const id = newId()
  if (!id) {
    return
  }
  imageImporting.value = true
  imageMessage.value = ''
  const { signal } = imageImportLifetime
  try {
    const image = await importBoardImage(file, signal)
    if (signal.aborted) {
      return
    }

    const center = boardPointAt(viewportCenter.value, offset.value, zoom.value)
    const scale = Math.min(1, 640 / Math.max(image.width, image.height),
      (viewportSize.value.width || 640) * 0.6 / (zoom.value * image.width),
      (viewportSize.value.height || 640) * 0.6 / (zoom.value * image.height))
    const width = image.width * scale
    const height = image.height * scale
    addImage({
      id, kind: 'image', assetId: image.assetId,
      x: center.x - width / 2, y: center.y - height / 2, width, height,
    })
  } catch (error) {
    if (!signal.aborted) {
      imageMessage.value = error instanceof Error ? error.message : 'Mondri could not import this image.'
    }
  } finally {
    imageImporting.value = false
  }
}

function zoomCentered(value: number) {
  if (pencil.drawing()) {
    return
  }
  setZoom(value, viewportCenter.value)
}

function navigateMinimap(point: Point) {
  setOffset({ x: point.x * zoom.value, y: point.y * zoom.value })
}

function queueShape(kind: ShapeKind) {
  if (!finishText()) {
    return
  }
  leavePencil()
  leavePan()
  leaveConnect()
  prepareShape(kind)
  focusCanvas()
}

function queueFrame(preset: FramePreset) {
  if (!chooseSelect()) {
    return
  }
  prepareFrame(preset)
  focusCanvas()
}

function handleToolShortcut(event: KeyboardEvent) {
  if (
    event.defaultPrevented || event.isComposing || event.repeat ||
    event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
  ) {
    return
  }

  const target = event.target
  if (document.querySelector('dialog[open]') || editor.value?.closest('[inert]')) {
    return
  }
  if (target instanceof HTMLElement) {
    if (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')) {
      return
    }
  }

  if (toolbar.value?.activateShortcut(event.key)) {
    event.preventDefault()
  }
}

function handleHistoryShortcut(event: KeyboardEvent) {
  if (
    event.key.toLowerCase() !== 'z' || (!event.ctrlKey && !event.metaKey) ||
    event.altKey || event.defaultPrevented || event.isComposing
  ) {
    return
  }

  const target = event.target
  if (
    textDraft.value || document.querySelector('dialog[open]') || editor.value?.closest('[inert]') ||
    (target instanceof HTMLElement && (
      target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')
    ))
  ) {
    return
  }

  event.preventDefault()
  if (!pencil.drawing() && !isDragging.value) {
    restoreHistory(event.shiftKey ? 'redo' : 'undo')
  }
}

function handleCanvasKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    finishText(false)
    chooseSelect()
    clearSelection()
  } else if (event.key === 'Delete') {
    event.preventDefault()
    deleteSelection()
  } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    if (!selectionSize.value) {
      return
    }

    event.preventDefault()
    openSelectionMenu()
  } else if (
    event.key.toLowerCase() === 'g' && !event.ctrlKey && !event.metaKey && !event.altKey &&
    !event.isComposing && !event.repeat
  ) {
    event.preventDefault()
    if (event.shiftKey) {
      ungroupSelection()
    } else {
      groupSelection()
    }
  }
}

function handleDuplicateShortcut(event: KeyboardEvent) {
  if (
    event.key.toLowerCase() !== 'd' || (!event.ctrlKey && !event.metaKey) ||
    event.altKey || event.shiftKey || event.defaultPrevented || event.isComposing ||
    !selectionSize.value || textDraft.value || document.querySelector('dialog[open]')
  ) {
    return
  }

  const target = event.target
  if (target instanceof HTMLElement && (
    target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')
  )) {
    return
  }

  event.preventDefault()
  if (!event.repeat) {
    runContextAction(duplicateSelection)
  }
}

function runContextAction(action: () => void) {
  action()
  focusCanvas()
}

function fuseBoardGroup(id = selectedGroupId.value) {
  if (id && chooseSelect()) {
    closeShapeMenu()
    runContextAction(() => { fusionMessage.value = fuseGroupById(id) ?? '' })
  }
}

const availableStackTargets = computed(() => stackingTargets(scene.value, groups.value, selectedIds.value))

function startStacking(direction: RelativeStacking) {
  closeShapeMenu()
  pendingStacking.value = { direction, offset: offset.value }
}

function previewStacking(target?: StackingTarget) {
  const current = pendingStacking.value
  const container = host.value
  if (!current || !container) {
    return
  }

  const frame = container.getBoundingClientRect()
  const theme = getComputedStyle(container)
  const colors = [
    theme.getPropertyValue('--color-selection-outline').trim() || '#244bff',
    theme.getPropertyValue('--color-brand-red').trim() || '#ff4538',
  ] as const
  const bounds = previewStackingTarget(target?.ids ?? [], colors)
  const picker = stackPicker.value?.getBounds()
  if (!bounds) {
    setOffset(current.offset, false)
    return
  }

  const screen = {
    x: bounds.x * zoom.value + current.offset.x,
    y: bounds.y * zoom.value + current.offset.y,
    width: bounds.width * zoom.value,
    height: bounds.height * zoom.value,
  }
  const viewport = { x: 0, y: 0, width: frame.width, height: frame.height }
  const covered = picker && intersectsBounds(screen, {
    x: picker.left - frame.left, y: picker.top - frame.top, width: picker.width, height: picker.height,
  })
  if (!covered && intersectsBounds(screen, viewport)) {
    setOffset(current.offset, false)
    return
  }

  const visibleHeight = picker && picker.right > frame.left && picker.left < frame.right
    ? Math.max(0, Math.min(frame.height, picker.top - frame.top))
    : frame.height
  setOffset({
    x: frame.width / 2 - (bounds.x + bounds.width / 2) * zoom.value,
    y: visibleHeight / 2 - (bounds.y + bounds.height / 2) * zoom.value,
  }, false)
}

function closeStacking() {
  previewStacking()
  pendingStacking.value = undefined
  void nextTick(focusCanvas)
}

function confirmStacking(target: StackingTarget) {
  const current = pendingStacking.value
  if (current) {
    closeStacking()
    changeStacking({ kind: current.direction, targetIds: target.ids })
  }
}

function stackAtEnd(kind: 'front' | 'back') {
  closeShapeMenu()
  changeStacking({ kind })
  focusCanvas()
}

function revealFromGroups(ids: readonly string[], member?: string) {
  if (!chooseSelect()) {
    return
  }
  const center = reveal(ids, member ? [member] : ids)
  if (center) {
    const frame = editor.value?.getBoundingClientRect()
    const drawer = editor.value?.nextElementSibling?.getBoundingClientRect()
    const visibleWidth = frame && drawer
      ? Math.min(frame.width, Math.max(0, drawer.left - frame.left))
      : viewportSize.value.width
    setOffset({
      x: visibleWidth / 2 - center.x * zoom.value,
      y: viewportCenter.value.y - center.y * zoom.value,
    })
  }
}

function renameFromGroups(kind: 'group' | 'element', id: string, value: string) {
  if (kind === 'group') {
    renameGroup(id, value)
  } else {
    renameElement(id, value)
  }
}

function cancelContextMenu() {
  closeShapeMenu()
  focusCanvas()
}

onMounted(() => {
  const container = host.value
  if (!container) {
    return
  }

  viewportSize.value = { width: container.clientWidth, height: container.clientHeight }
  const canvas = new Konva.Stage({ container, ...viewportSize.value })
  const styles = getComputedStyle(container)
  const content = attachShapes(canvas, {
    selectionColor: styles.getPropertyValue('--color-selection-outline').trim() || undefined,
    labelColor: styles.getPropertyValue('--color-text-secondary').trim() || undefined,
    labelOutline: styles.getPropertyValue('--color-canvas').trim() || undefined,
    clickElement: inspectIfOpen,
    doubleClickElement: id => openElementInspector('details', id),
  })
  attachViewport(content)
  stopConnectorStyle = observeConnectorStyle(container, setConnectorStyle)
  pencil.attachPencil(content)
  stage = canvas
  reserveIds()

  observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container
    if (canvas.width() !== width || canvas.height() !== height) {
      viewportSize.value = { width, height }
      canvas.size(viewportSize.value)
      closeShapeMenu()
    }
  })
  observer.observe(container)
  document.addEventListener('keydown', handleToolShortcut)
  document.addEventListener('keydown', handleHistoryShortcut)
  document.addEventListener('pointerdown', finishTextOnOutsideClick, true)
})

onUnmounted(() => {
  imageImportLifetime.abort()
  document.removeEventListener('keydown', handleToolShortcut)
  document.removeEventListener('keydown', handleHistoryShortcut)
  document.removeEventListener('pointerdown', finishTextOnOutsideClick, true)
  pencil.cancel()
  stopDrag()
  observer?.disconnect()
  cancelMarquee()
  stopConnectorStyle?.()
  disposeConnectors()
  stage?.destroy()
})
</script>

<template>
  <div class="board-layout">
    <div
      ref="editor"
      class="board-editor"
      @keydown="handleDuplicateShortcut"
    >
      <div
        ref="host"
        class="board-canvas"
        :style="{ '--board-grid-x': offset.x + 'px', '--board-grid-y': offset.y + 'px', '--board-zoom': zoom }"
        :class="{ 'is-placing': isPlacingShape || isPlacingFrame || isPencil || isConnecting, 'is-text': isText, 'is-panning': isPanning, 'is-dragging': isDragging }"
        role="region"
        aria-label="Board canvas"
        tabindex="0"
        @pointerdown="handleCanvasPointerdown"
        @click="handleBoardClick"
        @pointermove="movePointer"
        @pointerup="finishPointer"
        @pointercancel="cancelPointer"
        @lostpointercapture="cancelPointer"
        @wheel="handleScroll"
        @keydown="handleCanvasKeydown"
      />
      <div
        v-if="isConnecting"
        class="connection-dots"
        role="group"
        aria-label="Connection points"
        @wheel="handleScroll"
        @keydown.esc="handleCanvasKeydown"
      >
        <button
          v-for="dot in visibleConnectionDots"
          :key="dot.id + ':' + dot.side"
          class="connection-dot"
          type="button"
          :aria-label="`${dot.name}, ${dot.side} connection point`"
          :aria-pressed="isSource(dot.id, dot.side)"
          :class="{ 'is-current-source': selectedSource?.id === dot.id && selectedSource.side === dot.side }"
          :style="{ left: `${dot.x}px`, top: `${dot.y}px` }"
          @click="pickConnectorPort(dot.id, dot.side)"
        />
      </div>
      <BoardTextInput
        v-if="textDraft"
        :key="textDraft.id"
        v-model="textValue"
        :element="textDraft"
        :offset="offset"
        :zoom="zoom"
        :format="textStyle"
        @finish="commitText"
        @cancel="cancelText"
      />
      <BoardMinimap
        v-if="viewportSize.width && viewportSize.height"
        :scene="scene"
        :offset="{ x: offset.x / zoom, y: offset.y / zoom }"
        :viewport-size="{ width: viewportSize.width / zoom, height: viewportSize.height / zoom }"
        @navigate="navigateMinimap"
        @wheel="handleScroll($event, viewportCenter)"
      />
      <div
        v-if="isConnecting"
        class="frame-text-status connector-controls"
        @keydown.esc="handleCanvasKeydown"
      >
        <span role="status">{{ connectorError || (choosingDestinations
          ? 'Choose destination dots for the active source.'
          : 'Select source dots.') }}</span>
        <template v-if="choosingDestinations">
          <label v-if="sources.length > 1">
            Active source
            <select
              :value="selectedSource ? sources.indexOf(selectedSource) : -1"
              @change="chooseSource(($event.target as HTMLSelectElement).selectedIndex)"
            >
              <option
                v-for="(port, index) in sources"
                :key="port.id + ':' + port.side"
                :value="index"
              >
                {{ sourceNames.get(port.id) }} · {{ port.side }}
              </option>
            </select>
          </label>
          <label>
            Relation
            <select v-model="relation">
              <option
                v-for="kind in relationshipKinds"
                :key="kind"
                :value="kind"
              >
                {{ kind }}
              </option>
            </select>
          </label>
          <button
            type="button"
            @click="chooseSources"
          >
            Sources
          </button>
          <button
            type="button"
            :disabled="!links.length"
            @click="confirmConnector"
          >
            Connect ({{ links.length }})
          </button>
        </template>
        <button
          v-else
          type="button"
          :disabled="!sources.length"
          @click="chooseDestinations"
        >
          Choose destinations
        </button>
      </div>
      <p
        v-if="textOverflow || fusionMessage || imageMessage || imageImporting || idMessage"
        class="frame-text-status"
        role="status"
      >
        {{ textOverflow ? 'This text would extend beyond its frame.' : fusionMessage || imageMessage || idMessage || 'Importing image…' }}
      </p>
      <BoardZoom
        :zoom="zoom"
        @zoom-by="zoomCentered(zoom * $event)"
        @reset="zoomCentered(1)"
      />
      <BoardToolbar
        ref="toolbar"
        v-model:pencil-style="pencilStyle"
        v-model:text-style="toolbarTextStyle"
        :select-active="!isPlacingShape && !isPlacingFrame && !isPanning && !isPencil && !isText && !isConnecting"
        :connect-active="isConnecting"
        :frame-active="isPlacingFrame"
        :selected-frame="selectedFrame"
        :text-active="isText"
        :text-settings-target="selectedText?.id ?? (textDraft?.text ? textDraft.id : undefined)"
        :pencil-active="isPencil"
        :image-importing="imageImporting"
        :pan-active="isPanning"
        @choose-connect="chooseConnect"
        @choose-text="chooseText"
        @choose-pencil="choosePencil"
        @choose-select="chooseSelect"
        @choose-pan="choosePan"
        @choose-shape="queueShape"
        @choose-frame="queueFrame"
        @import-image="loadImage"
        @frame-background="setFrameBackground"
      />
      <ShapeContextMenu
        v-if="shapeMenuPosition"
        :position="shapeMenuPosition"
        :selection-size="selectionSize"
        :can-group="grouping.canGroup"
        :can-ungroup="grouping.canUngroup"
        :can-fuse="Boolean(selectedGroupId)"
        :can-add-to-group="Boolean(grouping.targetGroupId)"
        :can-stack="!selectedFrame && availableStackTargets.length > 0"
        :can-link-frame="Boolean(linkTarget)"
        :can-inspect="Boolean(contextElementId)"
        :can-unlink-frame="canUnlinkFrame"
        @inspect="openElementInspector('details')"
        @connections="openElementInspector('connections')"
        @cancel="cancelContextMenu"
        @dismiss="closeShapeMenu"
        @group="runContextAction(groupSelection)"
        @ungroup="runContextAction(ungroupSelection)"
        @fuse="fuseBoardGroup()"
        @add-to-group="runContextAction(addToGroup)"
        @link-frame="runContextAction(linkFrame)"
        @unlink-frame="runContextAction(unlinkFrame)"
        @duplicate="runContextAction(duplicateSelection)"
        @remove="runContextAction(deleteSelection)"
        @pick-stack-target="startStacking"
        @stack-at-end="stackAtEnd"
      />
    </div>
    <StackingTargetPicker
      v-if="pendingStacking"
      ref="stackPicker"
      :direction="pendingStacking.direction"
      :targets="availableStackTargets"
      @preview="previewStacking"
      @choose="confirmStacking"
      @close="closeStacking"
    />
    <BoardElementInspector
      v-if="connectionElement"
      ref="inspector"
      v-model:tab="inspectorTab"
      :element="connectionElement"
      @close="closeElementInspector"
      @shape-style="setShapeStyle(connectionElement.id, $event)"
      @name-visibility="setElementNameVisibility(connectionElement.id, $event)"
    >
      <template #details>
        <BoardElementMetadata
          :key="connectionElement.id"
          :element="connectionElement"
          @save="saveInspectedDetails"
        />
      </template>
      <template #connections>
        <BoardConnectionsPanel
          :key="connectionElement.id"
          :element="connectionElement"
          :scene="scene"
          :relationships="relationships"
          :message="connectionMessage"
          @connect="connectFromPanel"
          @reveal="revealConnection"
          @label="labelConnection"
          @reverse="reverseFromPanel"
          @remove="removeConnection"
        />
      </template>
    </BoardElementInspector>
    <BoardGroupsPanel
      v-else-if="groupsOpen"
      :scene="scene"
      :groups="groups"
      :selected-ids="selectedIds"
      :can-add="looseSelection.length > 0"
      :can-add-to-group="canAddToGroup"
      @close="emit('closeGroups')"
      @reveal="revealFromGroups"
      @rename="renameFromGroups"
      @add="addSelectionToGroup"
      @fuse="fuseBoardGroup"
      @remove="removeGroupMember"
    />
  </div>
</template>

<style scoped lang="scss">
@use '../../../app/styles/abstracts';
@use '../../../app/styles/components/controls';

.frame-text-status {
  position: absolute;
  inset: auto auto var(--space-4) var(--space-4);
  z-index: var(--layer-tools);
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: var(--color-text-primary);
}

.connector-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);

  button { @include controls.button; }
  select {
    @include controls.input;
    inline-size: auto;
  }
}
.board-layout {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: minmax(0, 1fr);
  inline-size: 100%;
  block-size: 100%;
}

.board-layout > .board-groups-panel,
.board-layout > .board-element-inspector {
  inline-size: var(--board-drawer-inline, 18rem);
  max-inline-size: 100%;

  @include abstracts.at-most(tablet) {
    position: absolute;
    max-inline-size: 80%;
    inset: 0 0 0 auto;
    z-index: var(--layer-popover);
    box-shadow: var(--shadow-floating);
  }
}

.board-layout > .board-element-inspector {
  --board-drawer-inline: var(--size-sidebar-max);

  @include abstracts.at-most(compact) {
    max-inline-size: 100%;
  }
}

.board-editor {
  position: relative;
  inline-size: 100%;
  block-size: 100%;
  overflow: hidden;
}

.connection-dots {
  position: absolute;
  inset: 0;
  z-index: var(--layer-canvas);
  pointer-events: none;
}

.connection-dot {
  @include abstracts.focus-ring;

  position: absolute;
  display: grid;
  place-items: center;
  inline-size: var(--size-target-min);
  block-size: var(--size-target-min);
  padding: 0;
  border: 0;
  border-radius: var(--radius-round);
  background: transparent;
  transform: translate(-50%, -50%);
  cursor: crosshair;
  pointer-events: auto;

  &::before {
    inline-size: var(--space-3);
    block-size: var(--space-3);
    border: var(--border-width) solid var(--color-selection-outline);
    border-radius: var(--radius-round);
    background: var(--color-surface-raised);
    box-shadow: var(--shadow-subtle);
    content: '';
  }

  &:hover::before, &[aria-pressed='true']::before {
    background: var(--color-selection-outline);
    box-shadow: 0 0 0 var(--focus-width) var(--color-surface-raised);
  }

  &.is-current-source::before {
    outline: var(--focus-width) solid var(--color-selection-outline);
    outline-offset: var(--focus-width);
  }
}

.board-canvas {
  inline-size: 100%;
  block-size: 100%;
  --board-grid-step: calc(var(--size-grid-step) * var(--board-zoom));

  background:
    radial-gradient(circle, var(--color-canvas-grid) var(--size-grid-dot), transparent var(--size-grid-dot))
    var(--board-grid-x) var(--board-grid-y) / var(--board-grid-step) var(--board-grid-step)
    var(--color-canvas);
  touch-action: none;

  &.is-placing {
    cursor: crosshair;
  }

  &.is-text {
    cursor: text;
  }

  &.is-panning {
    cursor: grab;
  }

  &.is-dragging {
    cursor: grabbing;
  }
}
</style>
