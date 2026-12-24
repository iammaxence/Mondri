<script setup lang="ts">
import Konva from 'konva'
import { computed, nextTick, ref, onMounted, onUnmounted, shallowRef, useTemplateRef, watch } from 'vue'
import BoardConnectionsPanel from './BoardConnectionsPanel.vue'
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
import { useBoardShapes } from '../composables/useBoardShapes'
import { emptyBoardHistory } from '../domain/boardHistory'
import type { BoardHistory } from '../domain/boardHistory'
import { shapeKindForShortcut } from '../domain/shapes'
import { createBoardText, defaultTextStyle } from '../domain/boardText'
import { defaultPencilStyle } from '../domain/pencil'
import { useBoardPencil } from '../composables/useBoardPencil'
import { useBoardViewport } from '../composables/useBoardViewport'
import type { Point, ShapeKind } from '../domain/shapes'
import type { BoardGroup, BoardRelationship, BoardScene, BoardText, FramePreset, PencilStyle, TextStyle } from '../../../shared/boardScene'

const props = withDefaults(defineProps<{
  initialShapes?: BoardScene
  initialRelationships?: readonly BoardRelationship[]
  initialGroups?: readonly BoardGroup[]
  initialHistory?: BoardHistory
  groupsOpen?: boolean
  initialOffset?: Point
  initialZoom?: number
}>(), {
  initialShapes: () => [],
  initialGroups: () => [],
  initialRelationships: () => [],
  initialHistory: () => emptyBoardHistory,
  initialOffset: () => ({ x: 0, y: 0 }),
  initialZoom: 1,
})
const pencilStyle = defineModel<PencilStyle>('pencilStyle', { default: () => defaultPencilStyle })
const textStyle = defineModel<TextStyle>('textStyle', { default: () => defaultTextStyle })
const isText = ref(false)
const textDraft = shallowRef<BoardText>()
const textValue = ref('')
const isPencil = ref(false)
const isConnecting = ref(false)
const connectSource = ref<string>()
const connectionInspectorId = ref<string>()
const connectionMessage = ref('')
const emit = defineEmits<{
  edit: [scene: BoardScene, groups: readonly BoardGroup[], relationships: readonly BoardRelationship[]]
  historyChange: [history: BoardHistory]
  closeGroups: []
  viewportMove: [offset: Point]
  viewportZoom: [zoom: number]
}>()
const editor = useTemplateRef<HTMLDivElement>('editor')
const toolbar = useTemplateRef<InstanceType<typeof BoardToolbar>>('toolbar')
const host = useTemplateRef<HTMLDivElement>('host')
const stackPicker = useTemplateRef<InstanceType<typeof StackingTargetPicker>>('stackPicker')
const pendingStacking = shallowRef<{ direction: RelativeStacking; offset: Point }>()
const viewportSize = shallowRef({ width: 0, height: 0 })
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
  reverseConnection,
  labelConnection,
  removeConnection,
  groups,
  selectedIds,
  looseSelection,
  renameElement,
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
  saveText,
  setTextVisible,
  clearSelection,
  cancelMarquee,
  duplicateSelection,
  deleteSelection,
  selectionSize,
  grouping,
  groupSelection,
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
)
const connectionElement = computed(() => scene.value.find(item => item.id === connectionInspectorId.value))
const sourceElement = computed(() => scene.value.find(item => item.id === connectSource.value))
watch(sourceElement, (element) => {
  if (!element && connectSource.value) {
    connectSource.value = undefined
    previewStackingTarget([], ['transparent', 'transparent'])
  }
})
watch(connectionElement, (element) => {
  if (!element) {
    connectionInspectorId.value = undefined
  }
})
const textOverflow = ref(false)
watch(() => selectedText.value?.id, () => {
  if (!textDraft.value) {
    textOverflow.value = false
  }
})
const toolbarTextStyle = computed({
  get: () => selectedText.value
    ? { fontSize: selectedText.value.fontSize, alignment: selectedText.value.alignment }
    : textStyle.value,
  set: (format: TextStyle) => {
    const text = selectedText.value
    if (!text) {
      textStyle.value = format
    } else if (text.fontSize !== format.fontSize || text.alignment !== format.alignment) {
      textOverflow.value = saveText({ ...text, ...format }) === false
    }
  },
})
const pencil = useBoardPencil(pencilStyle, offset, zoom, addStroke)
let stage: Konva.Stage | undefined
let observer: ResizeObserver | undefined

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
  textOverflow.value = false
  chooseText()
  textStyle.value = { fontSize: element.fontSize, alignment: element.alignment }
  textValue.value = element.text
  textDraft.value = element
  if (element.text) {
    setTextVisible(element.id, false)
  }
}

function finishText(save = true) {
  const draft = textDraft.value
  if (draft) {
    const { fontSize, alignment } = textStyle.value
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
  isText.value = false
  return true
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

function leaveConnect() {
  if (isConnecting.value) {
    isConnecting.value = false
    connectSource.value = undefined
    connectionMessage.value = ''
    previewStackingTarget([], ['transparent', 'transparent'])
  }
}

function chooseConnect() {
  if (!chooseSelect()) {
    return
  }
  connectionInspectorId.value = undefined
  connectionMessage.value = ''
  closeShapeMenu()
  isConnecting.value = true
  focusCanvas()
}

function openConnections() {
  const id = contextElementId.value
  closeShapeMenu()
  if (id) {
    connectionMessage.value = ''
    connectionInspectorId.value = id
  }
}

function closeConnections() {
  connectionInspectorId.value = undefined
  connectionMessage.value = ''
  void nextTick(focusCanvas)
}

function connectFromPanel(from: string, to: string) {
  connectionMessage.value = connectElements(from, to) ?? 'Connection added.'
}

function reverseFromPanel(id: string) {
  connectionMessage.value = reverseConnection(id) ?? 'Connection reversed.'
}

function revealConnection(id: string) {
  revealFromGroups([id], id)
}

function handleBoardClick(event: MouseEvent) {
  if (isConnecting.value && event.button === 0 && host.value) {
    const { left, top } = host.value.getBoundingClientRect()
    const hit = stage?.getIntersection({ x: event.clientX - left, y: event.clientY - top })?.id()
    if (!hit || !scene.value.some(item => item.id === hit)) {
      return
    }

    const source = connectSource.value
    connectionMessage.value = source ? connectElements(source, hit) ?? '' : ''
    if (!connectionMessage.value) {
      connectSource.value = hit
      const color = getComputedStyle(host.value).getPropertyValue('--color-selection-outline').trim()
      previewStackingTarget([hit], [color || '#244bff', color || '#244bff'])
    }
    return
  }
  handleTextClick(event)
}

function handleTextClick(event: MouseEvent) {
  if (!isText.value || textDraft.value || event.button !== 0 || !host.value) {
    return
  }

  const { left, top } = host.value.getBoundingClientRect()
  const position = { x: event.clientX - left, y: event.clientY - top }
  const id = stage?.getIntersection(position)?.id()
  const existing = scene.value.find(item => item.id === id)
  openTextEditor(existing?.kind === 'text' ? existing : createBoardText(
    crypto.randomUUID(),
    boardPointAt(position, offset.value, zoom.value),
    textStyle.value,
    (viewportSize.value.width - position.x) / zoom.value,
  ))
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

function handleShapeShortcut(event: KeyboardEvent) {
  if (
    event.defaultPrevented || event.isComposing || event.repeat ||
    event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
  ) {
    return
  }

  const target = event.target
  if (document.querySelector('dialog[open]')) {
    return
  }
  if (target instanceof HTMLElement) {
    if (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')) {
      return
    }
  }

  const kind = shapeKindForShortcut(event.key)
  if (!kind) {
    return
  }

  event.preventDefault()
  queueShape(kind)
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
  const selectionColor = getComputedStyle(container).getPropertyValue('--color-selection-outline').trim()
  const content = attachShapes(canvas, selectionColor || undefined, openTextEditor)
  attachViewport(content)
  pencil.attachPencil(content)
  stage = canvas

  observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container
    if (canvas.width() !== width || canvas.height() !== height) {
      viewportSize.value = { width, height }
      canvas.size(viewportSize.value)
      closeShapeMenu()
    }
  })
  observer.observe(container)
  document.addEventListener('keydown', handleShapeShortcut)
  document.addEventListener('keydown', handleHistoryShortcut)
  document.addEventListener('pointerdown', finishTextOnOutsideClick, true)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleShapeShortcut)
  document.removeEventListener('keydown', handleHistoryShortcut)
  document.removeEventListener('pointerdown', finishTextOnOutsideClick, true)
  pencil.cancel()
  stopDrag()
  observer?.disconnect()
  cancelMarquee()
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
      <p
        v-if="isConnecting"
        class="frame-text-status"
        role="status"
      >
        {{ connectionMessage || (sourceElement ? sourceElement.name + ' → Click the next element' : 'Click the first element') }}
      </p>
      <p
        v-if="textOverflow"
        class="frame-text-status"
        role="status"
      >
        This text would extend beyond its frame.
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
        :pan-active="isPanning"
        @choose-connect="chooseConnect"
        @choose-text="chooseText"
        @choose-pencil="choosePencil"
        @choose-select="chooseSelect"
        @choose-pan="choosePan"
        @choose-shape="queueShape"
        @choose-frame="queueFrame"
        @frame-background="setFrameBackground"
      />
      <ShapeContextMenu
        v-if="shapeMenuPosition"
        :position="shapeMenuPosition"
        :selection-size="selectionSize"
        :can-group="grouping.canGroup"
        :can-ungroup="grouping.canUngroup"
        :can-add-to-group="Boolean(grouping.targetGroupId)"
        :can-stack="!selectedFrame && availableStackTargets.length > 0"
        :can-link-frame="Boolean(linkTarget)"
        :can-inspect-connections="Boolean(contextElementId)"
        :can-unlink-frame="canUnlinkFrame"
        @connections="openConnections"
        @cancel="cancelContextMenu"
        @dismiss="closeShapeMenu"
        @group="runContextAction(groupSelection)"
        @ungroup="runContextAction(ungroupSelection)"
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
    <BoardConnectionsPanel
      v-if="connectionElement"
      :key="connectionElement.id"
      :element="connectionElement"
      :scene="scene"
      :relationships="relationships"
      :message="connectionMessage"
      @close="closeConnections"
      @connect="connectFromPanel"
      @reveal="revealConnection"
      @label="labelConnection"
      @reverse="reverseFromPanel"
      @remove="removeConnection"
    />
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
      @remove="removeGroupMember"
    />
  </div>
</template>

<style scoped lang="scss">
@use '../../../app/styles/abstracts';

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

.board-layout {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: minmax(0, 1fr);
  inline-size: 100%;
  block-size: 100%;
}

.board-layout > .board-groups-panel,
.board-layout > .board-connections-panel {
  inline-size: 18rem;
  max-inline-size: 100%;

  @include abstracts.at-most(tablet) {
    position: absolute;
    max-inline-size: 80%;
    inset: 0 0 0 auto;
    z-index: var(--layer-popover);
    box-shadow: var(--shadow-floating);
  }
}

.board-editor {
  position: relative;
  inline-size: 100%;
  block-size: 100%;
  overflow: hidden;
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
