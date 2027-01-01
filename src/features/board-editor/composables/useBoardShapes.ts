import type { ElementMetadata } from '../../../shared/elementMetadata'
import { updateElementDetails } from '../domain/boardMetadata'
import Konva from 'konva'
import { computed, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { applyShapeBounds, applyShapeStyle, applyStroke, applyTextNode, bakeGroupedText, readShapeBounds, readStroke, readTextPlacement, reflowTextNode } from '../renderers/shapeRenderer'
import { boundsBetween, expandSelection, intersectsBounds, selectionGrouping, setSelectionGroup, translateSelection } from '../domain/boardSelection'
import { reorderStack } from '../domain/boardStacking'
import type { StackingMove } from '../domain/boardStacking'
import { boardName, nameElements, resolveGroups } from '../domain/boardNames'
import { minimumTextWidth } from '../domain/boardText'
import { emptyBoardHistory, recordBoardEdit, stepBoardHistory } from '../domain/boardHistory'
import type { BoardHistory } from '../domain/boardHistory'
import { createShape, isBoardShape, minimumShapeSize, readShapeStyle } from '../domain/shapes'
import type { Point, ShapeBounds, ShapeKind } from '../domain/shapes'
import type { BoardElement, BoardGroup, BoardImage, BoardRelationship, BoardScene, BoardStroke, BoardText, ConnectionDraft, ConnectionSides, FramePreset, ShapeStyle } from '../../../shared/boardScene'
import { assignFrames, frameDragLimits, frameEditFits, setFrameLinks } from '../domain/boardFrames'
import { attachConnectors } from '../renderers/connectorRenderer'
import type { ConnectorStyle } from '../renderers/connectorStyle'
import { createElementLabels } from '../renderers/elementLabels'
import { createBoardElementNode } from '../renderers/boardPreview'
import { fuseGroup } from '../domain/boardFusion'
import { connectionSides, relationshipError } from '../domain/boardRelationships'
import { readConnectionAnchor } from '../renderers/connectionAnchors'
import { useBoardFrames } from './useBoardFrames'
import { duplicateElements, elementsToDuplicate } from '../domain/boardDuplication'
import { localBoardIds } from './useBoardIds'
import type { TakeBoardIds } from './useBoardIds'

const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const rectangleAnchors = [...corners, 'middle-left', 'middle-right', 'top-center', 'bottom-center']

export function useBoardShapes(
  initialShapes: BoardScene,
  shapeEditingBlocked: Readonly<Ref<boolean>>,
  onEdit: (shapes: BoardScene, groups: readonly BoardGroup[], relationships: readonly BoardRelationship[]) => void,
  initialGroups: readonly BoardGroup[] = [],
  historyOptions?: { initial: BoardHistory; onChange: (history: BoardHistory) => void },
  initialRelationships: readonly BoardRelationship[] = [],
  takeIds: TakeBoardIds = localBoardIds,
) {
  const newId = () => takeIds(1)?.[0]
  const pendingShape = ref<ShapeKind>()
  const isPlacingShape = computed(() => pendingShape.value !== undefined)
  const contextElementId = shallowRef<string>()
  const relationships = shallowRef(initialRelationships)
  const shapeMenuPosition = shallowRef<Point>()
  const shapes = shallowRef(nameElements(initialShapes))
  const groups = shallowRef(resolveGroups(initialShapes, initialGroups))
  const selectedIds = shallowRef<ReadonlySet<string>>(new Set())
  const selectedConnectorId = shallowRef<string>()
  const selectedElements = computed(() => shapes.value.filter(element => selectedIds.value.has(element.id)))
  const selectedGroupId = computed(() => {
    const id = selectedElements.value[0]?.groupId
    return id && selectedElements.value.length > 1 && selectedElements.value.every(element => element.groupId === id)
      ? id : undefined
  })
  const grouping = computed(() => {
    const options = selectionGrouping(shapes.value, selectedIds.value)
    const compatible = sameFrameOwner(selectedElements.value)
    return { ...options, canGroup: options.canGroup && compatible, targetGroupId: compatible ? options.targetGroupId : undefined }
  })
  const nodes = new Map<string, Konva.Shape>()
  let renderElement: ((element: BoardElement) => Konva.Shape) | undefined
  let selectIds: ((ids: Iterable<string>) => void) | undefined
  let transformer: Konva.Transformer | undefined
  let contentLayer: Konva.Layer | undefined
  let labels: Konva.Shape | undefined
  let connectors: ReturnType<typeof attachConnectors> | undefined
  let connectorDraft: readonly BoardRelationship[] = []
  let preview: Konva.Rect | undefined
  let drag: {
    node: Konva.Shape; origin: Point; ids: ReadonlySet<string>; members: ReadonlyMap<Konva.Shape, Point>
    limits: ReturnType<typeof frameDragLimits>
  } | undefined
  let history = historyOptions?.initial ?? emptyBoardHistory

  const {
    pendingFrame, isPlacingFrame, selectedFrame, canUnlinkFrame, linkTarget, linkFrame, unlinkFrame,
    prepareFrame: queueFramePlacement, cancelFramePlacement, placePresetFrame, placeFreeFrame, setFrameBackground,
  } = useBoardFrames({
    scene: shapes,
    newId,
    selected: selectedElements,
    commit,
    onLinkChange: closeShapeMenu,
    onPlace(frame, scene) {
      renderElement?.(frame)
      commit(scene)
      syncStack(scene)
      selectIds?.([frame.id])
    },
    onBackgroundChange(id, background) {
      nodes.get(id)?.fill(background ?? '')
    },
  })

  const canDragShapes = computed(() => !shapeEditingBlocked.value && !isPlacingShape.value && !isPlacingFrame.value)
  watch(canDragShapes, (enabled) => {
    nodes.forEach(node => node.draggable(enabled))
    connectors?.setInteractive(enabled)
  }, { flush: 'sync' })
  watch([selectedConnectorId, selectedIds], ([id, elements]) => {
    connectors?.setSelection(id, elements)
  }, { flush: 'sync' })

  let cancelMarquee: ((event?: PointerEvent) => void) | undefined

  function clearSelection() {
    cancelMarquee?.()
    transformer?.stopTransform()
    selectedIds.value = new Set()
    selectedConnectorId.value = undefined
    transformer?.nodes([])
  }

  watch(shapeEditingBlocked, (active) => {
    if (!active) {
      return
    }

    cancelShapePlacement()
    closeShapeMenu()
    clearSelection()
  }, { flush: 'sync' })

  function prepareShape(kind: ShapeKind) {
    cancelShapePlacement()
    closeShapeMenu()
    pendingShape.value = kind
    clearSelection()
  }

  function prepareFrame(preset: FramePreset) {
    cancelShapePlacement()
    closeShapeMenu()
    clearSelection()
    queueFramePlacement(preset)
  }

  function cancelShapePlacement() {
    if (pendingFrame.value) {
      cancelMarquee?.()
    }
    cancelFramePlacement()
    pendingShape.value = undefined
  }

  function closeShapeMenu() {
    shapeMenuPosition.value = undefined
    contextElementId.value = undefined
  }

  function commit(scene: BoardScene, records = groups.value, links = relationships.value) {
    if (scene === shapes.value && records === groups.value && links === relationships.value) {
      return
    }

    history = recordBoardEdit(history, { scene: shapes.value, groups: groups.value, relationships: relationships.value })
    shapes.value = nameElements(scene)
    groups.value = resolveGroups(shapes.value, records)
    relationships.value = links
    refreshConnections()
    contentLayer?.batchDraw()
    historyOptions?.onChange(history)
    onEdit(shapes.value, groups.value, relationships.value)
  }

  function refreshConnections() {
    if (relationships.value.length || connectors) {
      connectors?.sync([...relationships.value, ...connectorDraft], shapes.value.filter(element => element.kind === 'frame').length)
    }
  }

  function setConnectorStyle(style: ConnectorStyle) {
    connectors?.setStyle(style)
    refreshConnections()
  }

  function disposeConnectors() {
    connectors?.destroy()
    connectors = undefined
  }

  function syncStack(scene: BoardScene) {
    const ordered = [...scene.filter(element => element.kind === 'frame'), ...scene.filter(element => element.kind !== 'frame')]
    ordered.forEach((element, index) => nodes.get(element.id)?.zIndex(index))
    refreshConnections()
    labels?.moveToTop()
    transformer?.moveToTop()
    preview?.moveToTop()
  }

  function restoreHistory(direction: 'undo' | 'redo') {
    if (drag || transformer?.isTransforming()) {
      return
    }

    const current = { scene: shapes.value, groups: groups.value, relationships: relationships.value }
    const step = stepBoardHistory(history, current, direction)
    if (!step) {
      return
    }

    const selection = selectedIds.value
    clearSelection()
    closeShapeMenu()
    const nextElements = new Map(step.snapshot.scene.map(element => [element.id, element]))
    current.scene.forEach(element => {
      if (nextElements.get(element.id) !== element) {
        nodes.get(element.id)?.destroy()
        nodes.delete(element.id)
      }
    })
    shapes.value = step.snapshot.scene
    groups.value = step.snapshot.groups
    relationships.value = step.snapshot.relationships ?? []
    shapes.value.forEach(element => {
      if (!nodes.has(element.id)) {
        renderElement?.(element)
      }
    })
    syncStack(shapes.value)
    selectIds?.([...selection].filter(id => nextElements.has(id)))
    contentLayer?.draw()

    history = step.history
    historyOptions?.onChange(history)
    onEdit(shapes.value, groups.value, relationships.value)
  }

  const looseSelection = computed(() => shapes.value.filter(element =>
    element.kind !== 'frame' && !element.groupId && selectedIds.value.has(element.id)))

  function sameFrameOwner(elements: readonly BoardElement[]) {
    return new Set(elements.map(element => element.frameId ?? undefined)).size <= 1
  }

  function groupWithinFrame(ids: ReadonlySet<string>, groupId: string) {
    const members = shapes.value.filter(element => ids.has(element.id) || element.groupId === groupId)
    if (!sameFrameOwner(members)) {
      return shapes.value
    }

    const next = setSelectionGroup(shapes.value, ids, groupId)
    const memberIds = new Set(members.map(element => element.id))
    return members.some(element => element.frameId === null)
      ? setFrameLinks(next, memberIds, null)
      : assignFrames(next, memberIds)
  }

  function canAddToGroup(id: string) {
    return sameFrameOwner([...looseSelection.value, ...shapes.value.filter(element => element.groupId === id)])
  }

  function renameElement(id: string, value: string) {
    const name = boardName(value)
    if (!name || !shapes.value.some(element => element.id === id && element.name !== name)) {
      return
    }

    commit(shapes.value.map(element => element.id === id ? { ...element, name } : element))
  }

  function saveElementDetails(id: string, name: string, metadata: ElementMetadata) {
    const next = updateElementDetails(shapes.value, id, name, metadata)
    if (next === shapes.value) {
      return
    }

    commit(next)
  }

  function setElementNameVisibility(id: string, showName: boolean) {
    const element = shapes.value.find(item => item.id === id)
    if (!element || (element.showName !== false) === showName) {
      return
    }

    commit(shapes.value.map(item => item === element ? { ...item, showName } : item))
  }

  function setShapeStyle(id: string, style: ShapeStyle) {
    const shape = shapes.value.find(element => element.id === id)
    if (!shape || !isBoardShape(shape)) {
      return
    }

    const current = readShapeStyle(shape)
    if (current.background === style.background && current.borderColor === style.borderColor && current.cornerRadius === style.cornerRadius) {
      return
    }

    const node = nodes.get(id)
    if (node) {
      applyShapeStyle(node, style)
    }
    commit(shapes.value.map(element => element === shape ? { ...shape, ...style } : element))
  }

  function renameGroup(id: string, value: string) {
    const name = boardName(value)
    if (!name || !groups.value.some(group => group.id === id && group.name !== name)) {
      return
    }

    commit(shapes.value, groups.value.map(group => group.id === id ? { ...group, name } : group))
  }

  function addSelectionToGroup(id: string) {
    if (!groups.value.some(group => group.id === id) || !looseSelection.value.length) {
      return
    }

    const ids = new Set(looseSelection.value.map(element => element.id))
    const next = groupWithinFrame(ids, id)
    if (next === shapes.value) {
      return
    }
    commit(next)
    selectIds?.(shapes.value.filter(element => element.groupId === id).map(element => element.id))
  }

  function removeGroupMember(id: string) {
    const groupId = shapes.value.find(element => element.id === id)?.groupId
    if (!groupId) {
      return
    }

    const members = shapes.value.filter(element => element.groupId === groupId)
    const removed = members.length <= 2 ? members.map(element => element.id) : [id]
    commit(setSelectionGroup(shapes.value, new Set(removed)))
    selectIds?.(selectedIds.value)
  }

  function selectionBounds(ids: readonly string[]): ShapeBounds | undefined {
    const bounds = ids.flatMap(id => {
      const node = nodes.get(id)
      const layer = node?.getLayer()
      return node && layer ? [node.getClientRect({ relativeTo: layer })] : []
    })
    if (!bounds.length) {
      return
    }

    const x = Math.min(...bounds.map(rect => rect.x))
    const y = Math.min(...bounds.map(rect => rect.y))
    return {
      x, y,
      width: Math.max(...bounds.map(rect => rect.x + rect.width)) - x,
      height: Math.max(...bounds.map(rect => rect.y + rect.height)) - y,
    }
  }

  function reveal(ids: readonly string[], visibleIds = ids): Point | undefined {
    selectIds?.(ids)
    const bounds = selectionBounds(visibleIds)
    if (bounds) {
      return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
    }
  }

  function previewStackingTarget(ids: readonly string[], colors: readonly [string, string]): ShapeBounds | undefined {
    preview?.destroy()
    preview = undefined
    const layer = contentLayer
    const bounds = selectionBounds(ids)
    if (!layer || !bounds) {
      return
    }

    const zoom = layer.scaleX()
    const padding = 6 / zoom
    const width = bounds.width + padding * 2
    const height = bounds.height + padding * 2
    preview = new Konva.Rect({
      name: 'stacking-target-preview',
      x: bounds.x - padding,
      y: bounds.y - padding,
      width,
      height,
      cornerRadius: padding,
      listening: false,
      strokeWidth: 3 / zoom,
      dash: [0.1 / zoom, 7 / zoom],
      lineCap: 'round',
      strokeLinearGradientStartPoint: { x: 0, y: 0 },
      strokeLinearGradientEndPoint: { x: width, y: height },
      strokeLinearGradientColorStops: [0, colors[0], 0.45, colors[1], 1, colors[0]],
    })
    layer.add(preview)
    return bounds
  }

  function changeStacking(move: StackingMove) {
    if (selectedFrame.value) {
      return
    }
    const next = reorderStack(shapes.value, selectedIds.value, move)
    if (next === shapes.value) {
      return
    }

    syncStack(next)
    contentLayer?.draw()
    commit(next)
  }

  function duplicateSelection() {
    if (!canDragShapes.value || drag || transformer?.isTransforming() || !selectedIds.value.size) {
      return
    }

    const originals = elementsToDuplicate(shapes.value, selectedIds.value)
    const originalIds = new Set(originals.map(element => element.id))
    const copiedEdges = relationships.value.filter(edge => originalIds.has(edge.fromElementId) && originalIds.has(edge.toElementId))
    const originalGroups = new Set(originals.flatMap(element => element.groupId ? [element.groupId] : []))
    const originalConnectors = [...new Set(copiedEdges.flatMap(edge => edge.connectorId ? [edge.connectorId] : []))]
    const ids = takeIds(originals.length + originalGroups.size + originalConnectors.length + copiedEdges.length)?.values()
    if (!ids) {
      return
    }
    const elementIds = new Map(originals.map(element => [element.id, ids.next().value!]))
    const groupIds = new Map(Array.from(originalGroups, id => [id, ids.next().value!]))
    const connectorIds = new Map(originalConnectors.map(id => [id, ids.next().value!]))
    const copySelection = [...selectedIds.value].flatMap(id => {
      const copyId = elementIds.get(id)
      return copyId ? [copyId] : []
    })
    const duplicate = duplicateElements(shapes.value, groups.value, originals, elementIds, groupIds,
      24 / (contentLayer?.scaleX() ?? 1))

    closeShapeMenu()
    const copies = copiedEdges.map(edge => ({
      ...edge, id: ids.next().value!,
      fromElementId: elementIds.get(edge.fromElementId)!, toElementId: elementIds.get(edge.toElementId)!,
      connectorId: edge.connectorId ? connectorIds.get(edge.connectorId) : undefined,
    }))
    commit(duplicate.scene, duplicate.groups, copies.length ? [...relationships.value, ...copies] : relationships.value)
    for (const element of shapes.value) {
      if (duplicate.ids.has(element.id)) {
        renderElement?.(element)
      }
    }
    syncStack(shapes.value)
    selectIds?.(copySelection)
    contentLayer?.draw()
  }

  function deleteSelection() {
    closeShapeMenu()
    if (selectedConnectorId.value) {
      removeConnection(selectedConnectorId.value)
      return
    }

    const ids = selectedIds.value
    if (!ids.size) {
      return
    }

    clearSelection()
    const next = shapes.value.filter(shape => !ids.has(shape.id)).map(element =>
      element.kind !== 'frame' && element.frameId && ids.has(element.frameId)
        ? { ...element, frameId: undefined }
        : element)
    ids.forEach(id => {
      nodes.get(id)?.destroy()
      nodes.delete(id)
    })
    commit(next, groups.value, relationships.value.filter(edge => !ids.has(edge.fromElementId) && !ids.has(edge.toElementId)))
  }

  function getConnectionAnchors() {
    const layer = contentLayer
    if (!layer) {
      return []
    }

    return shapes.value.flatMap(element => {
      const node = nodes.get(element.id)
      return node?.visible() ? connectionSides.map(side => ({
        id: element.id, name: element.name, side, ...readConnectionAnchor(node, layer, side),
      })) : []
    })
  }

  function connectElements(from: string, to: string, sides: ConnectionSides = {}) {
    return connectBatch([{ kind: 'precedes', fromElementId: from, toElementId: to, ...sides }])
  }

  function previewConnections(drafts: readonly ConnectionDraft[]) {
    connectorDraft = drafts.map((draft, index) => ({ ...draft, id: `draft-connector-${index}` }))
    refreshConnections()
    contentLayer?.batchDraw()
  }

  function connectBatch(drafts: readonly ConnectionDraft[]) {
    if (!drafts.length) {
      return
    }
    const elementIds = new Set(shapes.value.map(element => element.id))
    const relationshipsWithDraft = [...relationships.value, ...drafts.map((draft, index) => ({ ...draft, id: `draft-connector-${index}` }))]
    for (const [index, { fromElementId, toElementId, kind }] of drafts.entries()) {
      if (!elementIds.has(fromElementId) || !elementIds.has(toElementId)) {
        return 'That element is no longer on the board.'
      }
      const error = relationshipError(relationshipsWithDraft, fromElementId, toElementId, kind, `draft-connector-${index}`)
      if (error) {
        return error
      }
    }
    const grouped = drafts.length > 1
    const ids = takeIds(drafts.length + Number(grouped))
    if (!ids) {
      return 'Waiting for board identifiers. Try again in a moment.'
    }
    const connectorId = grouped ? ids.at(-1) : undefined
    const additions = drafts.map((draft, index) => ({ ...draft, id: ids[index]!, ...(connectorId && { connectorId }) }))
    previewConnections([])
    commit(shapes.value, groups.value, [...relationships.value, ...additions])
  }

  function reverseConnection(id: string) {
    const edge = relationships.value.find(item => item.id === id)
    if (!edge) {
      return
    }
    const error = relationshipError(relationships.value, edge.toElementId, edge.fromElementId, edge.kind, id)
    if (error) {
      return error
    }
    const { fromElementId, toElementId, fromSide, toSide, ...details } = edge
    const reversed = {
      ...details, fromElementId: toElementId, toElementId: fromElementId,
      ...(toSide ? { fromSide: toSide } : {}),
      ...(fromSide ? { toSide: fromSide } : {}),
    }
    commit(shapes.value, groups.value, relationships.value.map(item => item === edge ? reversed : item))
  }

  function labelConnection(id: string, value: string) {
    const label = value.trim() || undefined
    if (relationships.value.some(edge => edge.id === id && edge.label !== label)) {
      commit(shapes.value, groups.value, relationships.value.map(edge => edge.id === id ? { ...edge, label } : edge))
    }
  }

  function removeConnection(id: string) {
    if (relationships.value.some(edge => edge.id === id)) {
      if (selectedConnectorId.value === id) {
        selectedConnectorId.value = undefined
      }
      commit(shapes.value, groups.value, relationships.value.filter(edge => edge.id !== id))
    }
  }

  function updateGrouping(groupId?: string) {
    closeShapeMenu()
    const next = groupId ? groupWithinFrame(selectedIds.value, groupId) : setSelectionGroup(shapes.value, selectedIds.value)
    if (next === shapes.value) {
      return
    }

    commit(next)
    selectIds?.(selectedIds.value)
  }

  function groupSelection() {
    if (grouping.value.canGroup) {
      const id = newId()
      if (id) {
        updateGrouping(id)
      }
    }
  }

  function addToGroup() {
    const { targetGroupId } = grouping.value
    if (targetGroupId) {
      updateGrouping(targetGroupId)
    }
  }

  function ungroupSelection() {
    if (grouping.value.canUngroup) {
      updateGrouping()
    }
  }

  function fuseGroupById(id: string): string | undefined {
    const group = groups.value.find(item => item.id === id)
    if (!group || !canDragShapes.value || drag || transformer?.isTransforming() || !renderElement) {
      return
    }

    const fusedId = newId()
    if (!fusedId) {
      return 'Waiting for board identifiers. Try again in a moment.'
    }
    const result = fuseGroup(shapes.value, relationships.value, group, fusedId)
    if ('error' in result) {
      return result.error
    }

    clearSelection()
    renderElement(result.fused)
    result.memberIds.forEach(memberId => {
      nodes.get(memberId)?.destroy()
      nodes.delete(memberId)
    })
    commit(result.scene, groups.value, result.relationships)
    syncStack(shapes.value)
    selectIds?.([result.fused.id])
  }

  function openSelectionMenu() {
    const bounds = transformer?.getClientRect()
    if (bounds && selectedIds.value.size) {
      contextElementId.value = selectedIds.value.values().next().value
      shapeMenuPosition.value = { x: bounds.x, y: bounds.y + bounds.height }
    }
  }

  function addStroke(stroke: BoardStroke) {
    renderElement?.(stroke)
    commit(assignFrames([...shapes.value, stroke], new Set([stroke.id])))
  }

  function addImage(image: BoardImage) {
    renderElement?.(image)
    commit(assignFrames([...shapes.value, image], new Set([image.id])))
    if (canDragShapes.value) {
      selectIds?.([image.id])
    }
  }

  function setTextVisible(id: string, visible: boolean) {
    nodes.get(id)?.visible(visible)
  }

  function saveText(text: BoardText) {
    const persisted = nodes.get(text.id)
    const node = persisted instanceof Konva.Text ? persisted : renderElement?.(text)
    if (!(node instanceof Konva.Text)) {
      return
    }

    applyTextNode(node, text)
    const current = shapes.value.find(element => element.id === text.id)
    const updated = {
      ...text, height: node.height(), name: current?.name, showName: current?.showName,
      groupId: current?.groupId, frameId: current?.frameId,
    }
    const next = persisted
      ? shapes.value.map(element => element.id === text.id ? updated : element)
      : [...shapes.value, updated]
    if (current?.kind === 'text' && current.frameId && !frameEditFits(shapes.value, next, new Set([text.id]))) {
      applyTextNode(node, current)
      transformer?.forceUpdate()
      return false
    }
    transformer?.forceUpdate()
    commit(persisted ? next : assignFrames(next, new Set([text.id])))
    return true
  }

  function attachShapes(canvas: Konva.Stage, {
    selectionColor = '#244bff', labelColor = '#52525b', labelOutline = '#ffffff', clickElement, doubleClickElement,
  }: {
    selectionColor?: string
    labelColor?: string
    labelOutline?: string
    clickElement?: (id: string) => void
    doubleClickElement?: (id: string) => void
  } = {}) {
    const layer = new Konva.Layer()
    canvas.add(layer)
    contentLayer = layer
    connectors = attachConnectors(layer, nodes)
    connectors.setInteractive(canDragShapes.value)
    labels = createElementLabels(layer, nodes, () => shapes.value, {
      text: labelColor, frame: selectionColor, outline: labelOutline,
    })
    layer.add(labels)
    layer.on('scaleXChange', refreshConnections)

    function resizeHandles() {
      const zoom = layer.scaleX()
      transformer?.setAttrs({
        anchorSize: 10 / zoom,
        anchorStrokeWidth: 1 / zoom,
        borderStrokeWidth: 1 / zoom,
        rotateAnchorOffset: 50 / zoom,
      })
    }

    layer.on('scaleXChange', resizeHandles)

    function finishTransform(targets: readonly Konva.Node[], grouped: boolean) {
      const transformed = new Map(targets.map(node => [node.id(), node]))
      const current = shapes.value
      const next = current.map(element => {
        const node = transformed.get(element.id)
        if (!(node instanceof Konva.Shape)) {
          return element
        }

        if (element.kind === 'stroke') {
          const updated = readStroke(node, element)
          applyStroke(node, updated)
          return updated
        }

        if (element.kind === 'text') {
          if (!(node instanceof Konva.Text)) {
            return element
          }
          return grouped ? bakeGroupedText(node, element) : readTextPlacement(node, element)
        }

        const bounds = readShapeBounds(node)
        applyShapeBounds(node, bounds)
        if (element.kind === 'frame') {
          return bounds.x === element.x && bounds.y === element.y &&
            bounds.width === element.width && bounds.height === element.height ? element : { ...element, ...bounds }
        }
        const rotation = node.rotation() || undefined
        return bounds.x === element.x && bounds.y === element.y &&
          bounds.width === element.width && bounds.height === element.height && rotation === (element.rotation || undefined)
          ? element : { ...element, ...bounds, rotation }
      })
      if (!frameEditFits(current, next, new Set(transformed.keys()))) {
        current.forEach(element => {
          const node = transformed.get(element.id)
          if (!(node instanceof Konva.Shape)) {
            return
          }
          node.skew({ x: 0, y: 0 })
          if (element.kind === 'stroke') {
            applyStroke(node, element)
          } else if (element.kind === 'text' && node instanceof Konva.Text) {
            applyTextNode(node, element)
          } else if (element.kind !== 'text') {
            node.rotation(element.rotation ?? 0)
            applyShapeBounds(node, element)
          }
        })
        transformer?.forceUpdate()
        refreshConnections()
        return
      }
      transformer?.forceUpdate()
      if (next.some((element, index) => element !== current[index])) {
        commit(next)
      }
    }

    function select(ids: Iterable<string>) {
      const requested = new Set(ids)
      const content = shapes.value.filter(element => element.kind !== 'frame' && requested.has(element.id))
      const selectionIds = content.length
        ? expandSelection(shapes.value, new Set(content.map(element => element.id)))
        : new Set([...requested].slice(0, 1))
      const selection = [...nodes.values()].filter(node => selectionIds.has(node.id()))
      if (!selection.length) {
        clearSelection()
        return
      }

      selectedConnectorId.value = undefined
      selectedIds.value = selectionIds

      if (!transformer) {
        transformer = new Konva.Transformer({
          rotateEnabled: true,
          flipEnabled: false,
          ignoreStroke: true,
          shiftBehavior: 'none',
          borderStroke: selectionColor,
          anchorStroke: selectionColor,
        })
        layer.add(transformer)
        resizeHandles()

        let changed = false
        transformer.on('transformstart', () => { changed = false })
        transformer.on('transform', () => { changed = true })
        transformer.on('transformend', () => {
          const targets = transformer?.nodes() ?? []
          if (targets.length > 1 && changed) {
            finishTransform(targets, true)
          }
        })
      }

      const [node] = selection
      const selected = shapes.value.filter(element => selectionIds.has(element.id))
      const groupId = selected[0]?.groupId
      const isImage = selection.length === 1 && selected[0]?.kind === 'image'
      const singleGroup = selection.length > 1 && !!groupId && selected.every(element => element.groupId === groupId)
      transformer.resizeEnabled(selection.length === 1 || singleGroup)
      transformer.rotateEnabled(!selectedFrame.value && (selection.length === 1 || singleGroup))
      transformer.shiftBehavior(isImage ? 'default' : 'none')
      transformer.nodes([...selection])
      transformer.moveToTop()
      if (selection.length !== 1 || !node) {
        transformer.keepRatio(true)
        transformer.enabledAnchors(corners)
        // Shape outlines keep a fixed width. Exclude them from the scaling box
        // so their changing share of its size cannot distort later drag steps.
        transformer.ignoreStroke(singleGroup && selected.some(element => element.kind !== 'stroke'))
        transformer.boundBoxFunc((previous, next) => {
          const { x, y } = layer.getAbsoluteScale()
          return next.width < x || next.height < y ? previous : next
        })
        return
      }

      const stroke = shapes.value.some(element => element.id === node.id() && element.kind === 'stroke')
      const isCircle = node instanceof Konva.Circle
      const isText = node instanceof Konva.Text
      const minimum = stroke || isText || isImage ? 1 : minimumShapeSize
      const minimumWidth = isText ? Math.max(minimumTextWidth, node.fontSize()) : minimum
      transformer.boundBoxFunc((previous, next) => {
        const { x, y } = layer.getAbsoluteScale()
        return next.width < minimumWidth * x || next.height < minimum * y ? previous : next
      })
      transformer.ignoreStroke(!stroke)
      const fixedRatio = isCircle || stroke || (selectedFrame.value && selectedFrame.value.preset !== 'free')
      transformer.keepRatio(Boolean(fixedRatio))
      transformer.enabledAnchors(isText ? ['middle-left', 'middle-right'] : fixedRatio || isImage ? corners : rectangleAnchors)
    }

    selectIds = select

    function addShapeNode(shape: BoardElement) {
      const node = createBoardElementNode(shape, selectionColor)
      if (node instanceof Konva.Text) {
        node.on('transform', () => {
          if ((transformer?.nodes().length ?? 0) <= 1) {
            reflowTextNode(node)
          }
        })
      }

      node.on('dragstart', () => {
        // The Transformer starts its own drag on the other attached nodes.
        if (drag) {
          return
        }
        const ids = selectedIds.value
        const members = new Map<Konva.Shape, Point>()
        const movingIds = ids.has(shape.id) ? ids : new Set([shape.id])
        if (shape.kind === 'frame' || movingIds.size > 1) {
          shapes.value.forEach(element => {
            const follows = shape.kind === 'frame' ? element.frameId === shape.id
              : element.id !== shape.id && movingIds.has(element.id)
            const member = follows ? nodes.get(element.id) : undefined
            if (member) {
              members.set(member, member.position())
            }
          })
        }
        drag = { node, origin: node.position(), ids: movingIds, members, limits: frameDragLimits(shapes.value, movingIds) }
      })

      node.dragBoundFunc(position => {
        if (!drag) {
          return position
        }
        const transform = layer.getAbsoluteTransform()
        const memberOrigin = drag.members.get(node)
        if (drag.node !== node) {
          return memberOrigin ? transform.point({
            x: memberOrigin.x + drag.node.x() - drag.origin.x,
            y: memberOrigin.y + drag.node.y() - drag.origin.y,
          }) : position
        }
        const proposed = transform.copy().invert().point(position)
        const { minX, maxX, minY, maxY } = drag.limits
        return transform.point({
          x: drag.origin.x + Math.max(minX, Math.min(proposed.x - drag.origin.x, maxX)),
          y: drag.origin.y + Math.max(minY, Math.min(proposed.y - drag.origin.y, maxY)),
        })
      })

      node.on('dragmove', () => {
        if (drag?.node === node && shape.kind === 'frame') {
          const dx = node.x() - drag.origin.x
          const dy = node.y() - drag.origin.y
          drag.members.forEach((origin, member) => member.position({ x: origin.x + dx, y: origin.y + dy }))
        }
      })

      node.on('dragend', () => {
        if (drag?.node !== node) {
          return
        }

        const { origin, ids } = drag
        drag = undefined
        const movedIds = shape.kind === 'frame'
          ? new Set(shapes.value.filter(element => element.id === shape.id || element.frameId === shape.id).map(element => element.id))
          : ids
        const next = translateSelection(shapes.value, movedIds, { x: node.x() - origin.x, y: node.y() - origin.y })
        if (next === shapes.value) {
          return
        }

        transformer?.forceUpdate()
        commit(shape.kind === 'frame' ? next : assignFrames(next, movedIds))
      })

      node.on('dragmove transform', refreshConnections)
      node.on('transformend', () => {
        if ((transformer?.nodes().length ?? 0) <= 1) {
          finishTransform([node], false)
        }
      })
      nodes.set(shape.id, node)
      node.draggable(canDragShapes.value)
      layer.add(node)
      labels?.moveToTop()
      return node
    }

    renderElement = addShapeNode
    shapes.value.forEach(addShapeNode)
    if (relationships.value.length || shapes.value.some(element => element.kind === 'frame')) {
      syncStack(shapes.value)
    }

    canvas.on('pointerclick', (event) => {
      if (shapeEditingBlocked.value || drag || event.evt.shiftKey || event.evt.button !== 0) {
        return
      }

      const id = event.target.id()
      if (nodes.has(id)) {
        clickElement?.(id)
      }
      if (selectedIds.value.size > 1 && selectedIds.value.has(id)) {
        select([id])
      }
    })

    canvas.on('pointerdblclick', (event) => {
      if (shapeEditingBlocked.value || isPlacingShape.value || isPlacingFrame.value || event.evt.button !== 0 || event.evt.shiftKey) {
        return
      }

      const id = event.target.id()
      if (nodes.has(id)) {
        doubleClickElement?.(id)
      }
    })

    canvas.on('contextmenu', (event) => {
      if (shapeEditingBlocked.value) {
        event.evt.preventDefault()
        return
      }

      const node = nodes.get(event.target.id())
      const point = canvas.getPointerPosition()
      if (!node || !point) {
        closeShapeMenu()
        return
      }

      event.evt.preventDefault()
      cancelShapePlacement()
      if (!selectedIds.value.has(node.id())) {
        select([node.id()])
      }
      contextElementId.value = node.id()
      shapeMenuPosition.value = point
    })

    let marquee: { pointerId: number; origin: Point; additive: boolean; box: Konva.Rect } | undefined

    function dismissMarquee(event?: PointerEvent) {
      if (!marquee || (event && marquee.pointerId !== event.pointerId)) {
        return
      }

      const { pointerId, box } = marquee
      marquee = undefined
      box.destroy()
      const content = canvas.getContent()
      if (content.hasPointerCapture?.(pointerId)) {
        content.releasePointerCapture(pointerId)
      }
    }

    cancelMarquee = dismissMarquee

    canvas.on('pointermove pointerup pointercancel', (event) => {
      if (!marquee || event.evt.pointerId !== marquee.pointerId) {
        return
      }
      if (event.type === 'pointercancel') {
        dismissMarquee(event.evt)
        return
      }

      const point = layer.getRelativePointerPosition()
      if (!point) {
        return
      }
      const { origin, additive, box } = marquee
      const bounds = boundsBetween(origin, point)
      if (pendingFrame.value === 'free' && event.type === 'pointerup') {
        dismissMarquee(event.evt)
        placeFreeFrame(bounds)
        return
      }
      const moved = Math.max(bounds.width, bounds.height) * layer.scaleX() >= 4
      if (event.type === 'pointermove') {
        box.setAttrs({ ...bounds, visible: moved })
        return
      }

      const selection = moved ? shapes.value.filter(element => {
        if (element.kind === 'frame') {
          return false
        }
        const node = nodes.get(element.id)
        return (additive && selectedIds.value.has(element.id)) ||
          (node && intersectsBounds(bounds, node.getClientRect({ relativeTo: layer })))
      }) : undefined
      dismissMarquee(event.evt)
      if (selection) {
        select(selection.map(element => element.id))
      }
    })

    canvas.on('pointerdown', (event) => {
      if (shapeEditingBlocked.value || marquee || event.evt.button !== 0 || (transformer && event.target.getParent() === transformer)) {
        return
      }

      const connectorId = canDragShapes.value ? connectors?.idAt(event.target) : undefined
      if (connectorId) {
        if (selectedConnectorId.value !== connectorId) {
          clearSelection()
          closeShapeMenu()
          selectedConnectorId.value = connectorId
        }
        return
      }

      const nodeAtPointer = nodes.get(event.target.id())
      if (nodeAtPointer && !pendingFrame.value) {
        pendingShape.value = undefined
        const hitFrame = shapes.value.some(element => element.id === nodeAtPointer.id() && element.kind === 'frame')
        if (hitFrame || selectedFrame.value) {
          select([nodeAtPointer.id()])
        } else if (event.evt.shiftKey) {
          const id = nodeAtPointer.id()
          const ids = selectedIds.value
          if (ids.has(id)) {
            const members = expandSelection(shapes.value, new Set([id]))
            select([...ids].filter(selectedId => !members.has(selectedId)))
          } else {
            select([...ids, id])
          }
        } else if (!selectedIds.value.has(nodeAtPointer.id())) {
          select([nodeAtPointer.id()])
        }
        return
      }

      const kind = pendingShape.value
      const point = layer.getRelativePointerPosition()
      if (!point) {
        return
      }
      if (placePresetFrame(point)) {
        return
      }
      if (!kind) {
        const additive = event.evt.shiftKey
        if (!additive) {
          clearSelection()
        }
        const box = new Konva.Rect({
          stroke: selectionColor || 'blue',
          strokeWidth: 1,
          dash: [4 / layer.scaleX(), 3 / layer.scaleX()],
          strokeScaleEnabled: false,
          listening: false,
          visible: false,
          opacity: 0.7,
        })
        layer.add(box)
        marquee = { pointerId: event.evt.pointerId, origin: point, additive, box }
        canvas.getContent().setPointerCapture?.(event.evt.pointerId)
        return
      }

      const id = newId()
      if (!id) {
        return
      }
      const shape = createShape(kind, id, point)
      const node = addShapeNode(shape)
      commit(assignFrames([...shapes.value, shape], new Set([shape.id])))
      pendingShape.value = undefined
      select([node.id()])
    })

    return layer
  }

  return {
    scene: computed(() => shapes.value),
    relationships: computed(() => relationships.value),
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
    selectedText: computed(() => {
      if (selectedIds.value.size !== 1) {
        return
      }
      const element = shapes.value.find(item => selectedIds.value.has(item.id))
      return element?.kind === 'text' ? element : undefined
    }),
    isPlacingShape,
    isPlacingFrame,
    selectedFrame,
    canUnlinkFrame,
    linkTarget,
    unlinkFrame,
    linkFrame,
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
    cancelMarquee: (event?: PointerEvent) => cancelMarquee?.(event),
    selectionSize: computed(() => selectedIds.value.size),
    duplicateSelection,
    deleteSelection,
    grouping,
    groupSelection,
    selectedGroupId,
    fuseGroupById,
    addToGroup,
    ungroupSelection,
    openSelectionMenu,
    closeShapeMenu,
    shapeMenuPosition,
  }
}
