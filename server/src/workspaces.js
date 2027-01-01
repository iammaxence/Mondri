import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { boardArchiveInstructionLimit, relationshipKinds } from './boardArchiveSchema.js'
import { archiveLimits } from './boardArchiveLimits.js'
import { ArchiveError, copyArchive, inspectBoardArchive } from './boardArchives.js'

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function nameFrom(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) {
    throw new RequestError(400, 'Enter a name between 1 and 120 characters.')
  }
  return value.trim()
}

function textFrom(value) {
  if (typeof value !== 'string' || value.length > 20000) {
    throw new RequestError(400, 'Enter up to 20,000 characters.')
  }
  return value
}

const workspacePigments = new Set(['blue', 'red', 'yellow'])

function pigmentsFrom(value) {
  if (
    !Array.isArray(value) || !value.length ||
    !value.every(pigment => workspacePigments.has(pigment)) ||
    new Set(value).size !== value.length
  ) {
    throw new RequestError(400, 'Choose at least one pigment, with no duplicates.')
  }
  return value
}

const finite = value => typeof value === 'number' && Number.isFinite(value)
const framePresets = new Set(['free', 'slide-wide', 'slide-standard', 'a4-portrait', 'a4-landscape', 'letter-portrait', 'letter-landscape'])
const boardImageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/bmp'])

const fieldKinds = new Set(['text', 'number', 'boolean', 'url'])

function fieldIdFrom(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 120) {
    throw new RequestError(400, 'Invalid metadata identifier.')
  }
  return value
}

function fieldValueFrom(kind, value) {
  const valid = value === null ||
    (kind === 'number' && finite(value)) ||
    (kind === 'boolean' && typeof value === 'boolean') ||
    ((kind === 'text' || kind === 'url') && typeof value === 'string' && value.length <= 20000 &&
      (kind === 'text' || URL.canParse(value)))
  if (!valid) {
    throw new RequestError(400, 'Invalid metadata field value.')
  }
  return value
}

function fieldsFrom(value, includeValues) {
  if (!Array.isArray(value) || value.length > 50) {
    throw new RequestError(400, 'Use up to 50 metadata fields.')
  }
  const ids = new Set()
  return value.map(field => {
    const id = fieldIdFrom(field?.id)
    const { name, kind } = field
    if (!fieldKinds.has(kind) || ids.has(id)) {
      throw new RequestError(400, 'Invalid metadata field.')
    }
    ids.add(id)
    return { id, name: nameFrom(name), kind, ...(includeValues ? { value: fieldValueFrom(kind, field.value) } : {}) }
  })
}

function metadataFrom(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RequestError(400, 'Invalid element metadata.')
  }
  const { notes, type, fields } = value
  const snapshot = type === undefined ? undefined : { id: fieldIdFrom(type?.id), name: nameFrom(type.name) }
  return {
    notes: textFrom(notes),
    ...(snapshot ? { type: snapshot } : {}),
    fields: fieldsFrom(fields, true),
  }
}

function sceneFrom(value, imageExists, drawingOnly = false) {
  if (!Array.isArray(value)) {
    throw new RequestError(400, 'Invalid board scene.')
  }
  const ids = new Set()
  const frameIds = new Set(value.filter(element => element?.kind === 'frame').map(frame => frame.id))
  return value.map(shape => {
    if (!shape || typeof shape.id !== 'string' || !shape.id || ids.has(shape.id)) {
      throw new RequestError(400, 'Invalid element in board scene.')
    }
    ids.add(shape.id)
    const { rotation, groupId, frameId, name, showName, metadata } = shape
    if (drawingOnly && (shape.kind === 'frame' || shape.kind === 'fused' || groupId !== undefined || frameId !== undefined)) {
      throw new RequestError(400, 'Invalid drawing in fused element.')
    }
    if (rotation !== undefined && !finite(rotation)) {
      throw new RequestError(400, 'Invalid element rotation.')
    }
    if (showName !== undefined && typeof showName !== 'boolean') {
      throw new RequestError(400, 'Invalid element name visibility.')
    }
    if (groupId !== undefined && (typeof groupId !== 'string' || !groupId.trim() || groupId.length > 120)) {
      throw new RequestError(400, 'Invalid element group.')
    }
    if (frameId !== undefined && frameId !== null && (typeof frameId !== 'string' || !frameIds.has(frameId))) {
      throw new RequestError(400, 'Invalid element frame.')
    }
    const placement = {
      ...(name === undefined ? {} : { name: nameFrom(name) }),
      ...(showName === undefined ? {} : { showName }),
      ...(metadata === undefined ? {} : { metadata: metadataFrom(metadata) }),
      ...(rotation === undefined ? {} : { rotation }),
      ...(groupId === undefined ? {} : { groupId }),
      ...(frameId === undefined ? {} : { frameId }),
    }

    if (shape.kind === 'frame') {
      const { id, kind, preset, x, y, width, height, background } = shape
      if (
        !framePresets.has(preset) || ![x, y, width, height].every(finite) || width <= 0 || height <= 0 ||
        rotation !== undefined || groupId !== undefined || frameId !== undefined ||
        (background !== undefined && background !== null &&
          (typeof background !== 'string' || !/^#[0-9a-f]{6}$/i.test(background)))
      ) {
        throw new RequestError(400, 'Invalid frame in board scene.')
      }
      return { id, kind, preset, x, y, width, height, ...placement, ...(background === undefined ? {} : { background }) }
    }

    if (shape.kind === 'text') {
      const { id, kind, x, y, width, height, text, fontSize, alignment } = shape
      if (
        ![x, y, width, height, fontSize].every(finite) || width <= 0 || height <= 0 || fontSize <= 0 ||
        typeof text !== 'string' || !text.trim() || text.length > 20000 ||
        !['left', 'center', 'right'].includes(alignment)
      ) {
        throw new RequestError(400, 'Invalid text in board scene.')
      }

      return { id, kind, x, y, width, height, text, fontSize, alignment, ...placement }
    }

    if (shape.kind === 'stroke') {
      const { id, kind, x, y, strokeWidth, color, points } = shape
      if (
        ![x, y].every(finite) || !finite(strokeWidth) || strokeWidth <= 0 ||
        typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color) ||
        !Array.isArray(points) || !points.length || !points.every(point => point && finite(point.x) && finite(point.y))
      ) {
        throw new RequestError(400, 'Invalid pencil stroke in board scene.')
      }

      return { id, kind, x, y, ...placement, strokeWidth, color, points: points.map(({ x, y }) => ({ x, y })) }
    }

    const { id, kind, x, y, width, height, background, borderColor, borderWidth, cornerRadius } = shape
    if (kind === 'image') {
      const { assetId } = shape
      if (
        ![x, y, width, height].every(finite) || width <= 0 || height <= 0 ||
        typeof assetId !== 'string' || !imageExists(assetId)
      ) {
        throw new RequestError(400, 'Invalid image in board scene.')
      }
      return { id, kind, x, y, width, height, assetId, ...placement }
    }

    if (kind === 'fused') {
      const { contentWidth, contentHeight, parts } = shape
      if (
        ![x, y, width, height, contentWidth, contentHeight].every(finite) ||
        [width, height, contentWidth, contentHeight].some(size => size <= 0) ||
        !Array.isArray(parts) || parts.length < 2
      ) {
        throw new RequestError(400, 'Invalid fused element in board scene.')
      }
      return {
        id, kind, x, y, width, height, ...placement, contentWidth, contentHeight,
        parts: parts.map(part => {
          if (!Array.isArray(part?.transform) || part.transform.length !== 6 || !part.transform.every(finite)) {
            throw new RequestError(400, 'Invalid drawing transform in fused element.')
          }
          return { drawing: sceneFrom([part.drawing], imageExists, true)[0], transform: part.transform }
        }),
      }
    }
    if (
      !['rectangle', 'circle', 'ellipse', 'diamond'].includes(kind) ||
      ![x, y, width, height].every(finite) ||
      width <= 0 || height <= 0 ||
      (kind === 'circle' && width !== height) ||
      (background !== undefined && background !== null &&
        (typeof background !== 'string' || !/^#[0-9a-f]{6}$/i.test(background))) ||
      (borderColor !== undefined && (typeof borderColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(borderColor))) ||
      (borderWidth !== undefined && (!finite(borderWidth) || borderWidth <= 0)) ||
      (cornerRadius !== undefined && (!finite(cornerRadius) || cornerRadius < 0))
    ) {
      throw new RequestError(400, 'Invalid shape in board scene.')
    }
    return {
      id, kind, x, y, width, height, ...placement,
      ...(background === undefined ? {} : { background }),
      ...(borderColor === undefined ? {} : { borderColor }),
      ...(borderWidth === undefined ? {} : { borderWidth }),
      ...(cornerRadius === undefined ? {} : { cornerRadius }),
    }
  })
}

function relationshipsFrom(value, elements) {
  if (!Array.isArray(value)) {
    throw new RequestError(400, 'Invalid board relationships.')
  }
  const elementIds = new Set(elements.map(element => element.id))
  const ids = new Set()
  const connections = new Set()
  const sides = new Set(['top', 'right', 'bottom', 'left'])
  return value.map(edge => {
    const { id, kind, connectorId, fromElementId, toElementId, fromSide, toSide, label } = edge ?? {}
    if (
      typeof id !== 'string' || !id.trim() || ids.has(id) || !relationshipKinds.includes(kind) ||
      (connectorId !== undefined && (typeof connectorId !== 'string' || !connectorId.trim())) ||
      !elementIds.has(fromElementId) || !elementIds.has(toElementId) || fromElementId === toElementId ||
      (fromSide !== undefined && !sides.has(fromSide)) || (toSide !== undefined && !sides.has(toSide)) ||
      (label !== undefined && (typeof label !== 'string' || label.length > 120))
    ) {
      throw new RequestError(400, 'Invalid board relationship.')
    }
    const connection = JSON.stringify([fromElementId, toElementId, kind])
    if (connections.has(connection)) {
      throw new RequestError(400, 'Duplicate board relationship.')
    }
    ids.add(id)
    connections.add(connection)
    return {
      id, kind, fromElementId, toElementId,
      ...(connectorId === undefined ? {} : { connectorId }),
      ...(fromSide === undefined ? {} : { fromSide }),
      ...(toSide === undefined ? {} : { toSide }),
      ...(label?.trim() ? { label: label.trim() } : {}),
    }
  })
}

async function readBody(request, limit, tooLargeMessage) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > limit) {
      throw new RequestError(413, tooLargeMessage)
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function jsonBody(request) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new RequestError(415, 'Use application/json.')
  }
  const bytes = await readBody(request, 8 * 1024 * 1024, 'Board payload is too large.')
  let body
  try {
    body = JSON.parse(bytes.toString('utf8'))
  } catch {
    throw new RequestError(400, 'Invalid JSON.')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new RequestError(400, 'Expected a JSON object.')
  }
  return body
}

export function createWorkspaceServer(filename) {
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, brief TEXT NOT NULL DEFAULT ''
    ) STRICT;
    CREATE TABLE IF NOT EXISTS boards (
      id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id),
      name TEXT NOT NULL, instructions TEXT NOT NULL DEFAULT '',
      revision INTEGER NOT NULL DEFAULT 0, scene TEXT NOT NULL DEFAULT '[]'
    ) STRICT;
    CREATE TABLE IF NOT EXISTS workspace_identities (
      workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
      pigments TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS element_types (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, fields TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS board_images (
      id TEXT PRIMARY KEY, media_type TEXT NOT NULL, bytes BLOB NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS boards_workspace_idx ON boards(workspace_id);
  `)
  const listWorkspaces = db.prepare(`
    SELECT w.id, w.name, w.brief, identity.pigments
    FROM workspaces w
    LEFT JOIN workspace_identities identity ON identity.workspace_id = w.id
    ORDER BY w.rowid
  `)
  const listBoards = db.prepare('SELECT id, workspace_id AS workspaceId, name, instructions FROM boards ORDER BY rowid')
  const getWorkspace = db.prepare('SELECT id, name, brief FROM workspaces WHERE id = ?')
  const getBoard = db.prepare('SELECT id, workspace_id AS workspaceId, name, instructions, revision, scene FROM boards WHERE id = ?')
  const insertWorkspace = db.prepare('INSERT INTO workspaces (id, name) VALUES (?, ?)')
  const insertBoard = db.prepare('INSERT INTO boards (id, workspace_id, name) VALUES (?, ?, ?)')
  const deleteBoard = db.prepare('DELETE FROM boards WHERE id = ?')
  const countWorkspaceBoards = db.prepare('SELECT count(*) AS count FROM boards WHERE workspace_id = ?')
  const deleteWorkspaceBoards = db.prepare('DELETE FROM boards WHERE workspace_id = ?')
  const deleteWorkspace = db.prepare('DELETE FROM workspaces WHERE id = ?')
  const setWorkspacePigments = db.prepare(`
    INSERT INTO workspace_identities (workspace_id, pigments)
    SELECT id, ? FROM workspaces WHERE id = ?
    ON CONFLICT(workspace_id) DO UPDATE SET pigments = excluded.pigments
  `)
  const setWorkspaceName = db.prepare('UPDATE workspaces SET name = ? WHERE id = ?')
  const setBoardName = db.prepare('UPDATE boards SET name = ? WHERE id = ?')
  const setBrief = db.prepare('UPDATE workspaces SET brief = ? WHERE id = ?')
  const setInstructions = db.prepare('UPDATE boards SET instructions = ? WHERE id = ?')
  const setScene = db.prepare('UPDATE boards SET revision = revision + 1, scene = ? WHERE id = ? AND revision = ?')
  const insertImportedBoard = db.prepare('INSERT INTO boards (id, workspace_id, name, instructions, scene) VALUES (?, ?, ?, ?, ?)')

  const listElementTypes = db.prepare('SELECT id, name, fields FROM element_types ORDER BY name COLLATE NOCASE, id')
  const insertElementType = db.prepare('INSERT INTO element_types (id, name, fields) VALUES (?, ?, ?)')
  const setElementType = db.prepare('UPDATE element_types SET name = ?, fields = ? WHERE id = ?')
  const insertImage = db.prepare('INSERT INTO board_images (id, media_type, bytes) VALUES (?, ?, ?)')
  const getImage = db.prepare('SELECT media_type AS mediaType, bytes FROM board_images WHERE id = ?')
  const hasImage = db.prepare('SELECT 1 FROM board_images WHERE id = ?')

  function requireRecord(query, id) {
    const row = query.get(id)
    if (!row) {
      throw new RequestError(404, 'Workspace or board not found.')
    }
    return row
  }

  async function route(request) {
    const { method } = request
    const { pathname: path, searchParams } = new URL(request.url, 'http://api.internal')
    const workspaceRoute = /^\/api\/workspaces\/([^/]+)(\/boards)?$/.exec(path)
    const boardRoute = /^\/api\/boards\/([^/]+)(\/scene)?$/.exec(path)
    const imageRoute = /^\/api\/board-images\/([^/]+)$/.exec(path)
    const elementTypeRoute = /^\/api\/element-types\/([^/]+)$/.exec(path)
    const transferRoute = /^\/api\/workspaces\/([^/]+)\/board-import(\/preview)?$/.exec(path)
    if (method === 'POST' && transferRoute) {
      const workspaceId = transferRoute[1]
      requireRecord(getWorkspace, workspaceId)
      if (request.headers['content-type'] !== 'application/zip') {
        throw new RequestError(415, 'Choose a Mondri ZIP archive.')
      }
      try {
        const bytes = await readBody(request, archiveLimits.bytes, 'The board archive is too large.')
        const archive = await inspectBoardArchive(bytes)
        const validScene = sceneFrom(archive.scene, id => archive.assetIds.has(id))
        relationshipsFrom(archive.relationships, validScene)
        const { instructions: archiveInstructions, importedInstructions: previousInstructions = [] } = archive.board
        if (transferRoute[2]) {
          return [200, {
            name: archive.board.name, elements: validScene.length,
            connections: archive.relationships.length, images: archive.images.length, instructions: archiveInstructions,
          }]
        }

        const instructions = searchParams.get('applyInstructions') === 'true' ? archiveInstructions : ''
        const importedInstructions = [...new Set(
          !instructions && archiveInstructions ? [...previousInstructions, archiveInstructions] : previousInstructions,
        )]
        if (importedInstructions.length > boardArchiveInstructionLimit) {
          throw new ArchiveError('The board contains too many archived instructions.')
        }
        const { name, images, ...content } = copyArchive({ ...archive, scene: validScene })
        const id = randomUUID()
        db.exec('BEGIN IMMEDIATE')
        try {
          requireRecord(getWorkspace, workspaceId)
          for (const image of images) {
            insertImage.run(image.id, image.mediaType, image.bytes)
          }
          insertImportedBoard.run(id, workspaceId, name, instructions, JSON.stringify({
            ...content, ...(importedInstructions.length && { importedInstructions }),
          }))
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
        return [201, { id, workspaceId, name, instructions }]
      } catch (error) {
        if (error instanceof ArchiveError) {
          throw new RequestError(400, error.message)
        }
        throw error
      }
    }
    if (path === '/api/board-ids' && method === 'POST') {
      const { count } = await jsonBody(request)
      if (!Number.isInteger(count) || count < 1 || count > 10_000) {
        throw new RequestError(400, 'Request between 1 and 10,000 board identifiers.')
      }
      return [200, { ids: Array.from({ length: count }, () => randomUUID()) }]
    }
    if (path === '/api/board-images' && method === 'POST') {
      const mediaType = request.headers['content-type']
      if (!boardImageTypes.has(mediaType)) {
        throw new RequestError(415, 'Choose a PNG, JPEG, WebP, GIF, AVIF, or BMP image.')
      }
      const bytes = await readBody(request, 20 * 1024 * 1024, 'Choose an image up to 20 MB.')
      if (!bytes.length) {
        throw new RequestError(400, 'The image file is empty.')
      }
      const id = randomUUID()
      insertImage.run(id, mediaType, bytes)
      return [201, { id }]
    }
    if (imageRoute && method === 'GET') {
      const image = getImage.get(imageRoute[1])
      if (!image) {
        throw new RequestError(404, 'Image not found.')
      }
      return [200, image.bytes, image.mediaType]
    }
    if (path === '/api/element-types' && method === 'GET') {
      return [200, listElementTypes.all().map(type => ({ ...type, fields: JSON.parse(type.fields) }))]
    }
    if (path === '/api/element-types' && method === 'POST') {
      const body = await jsonBody(request)
      const type = { id: randomUUID(), name: nameFrom(body.name), fields: fieldsFrom(body.fields, false) }
      insertElementType.run(type.id, type.name, JSON.stringify(type.fields))
      return [201, type]
    }
    if (elementTypeRoute && method === 'PUT') {
      const id = elementTypeRoute[1]
      const body = await jsonBody(request)
      const type = { id, name: nameFrom(body.name), fields: fieldsFrom(body.fields, false) }
      if (!setElementType.run(type.name, JSON.stringify(type.fields), type.id).changes) {
        throw new RequestError(404, 'Element type not found.')
      }
      return [200, type]
    }
    if (path === '/api/workspaces' && method === 'GET') {
      const byWorkspace = Map.groupBy(listBoards.all(), board => board.workspaceId)
      return [200, listWorkspaces.all().map(({ pigments, ...workspace }) => ({
        ...workspace,
        ...(pigments === null ? {} : { pigments: JSON.parse(pigments) }),
        boards: byWorkspace.get(workspace.id) ?? [],
      }))]
    }
    if (path === '/api/workspaces' && method === 'POST') {
      const name = nameFrom((await jsonBody(request)).name)
      const id = randomUUID()
      const boardId = randomUUID()
      const board = { id: boardId, workspaceId: id, name: 'Untitled board', instructions: '' }
      db.exec('BEGIN IMMEDIATE')
      try {
        insertWorkspace.run(id, name)
        insertBoard.run(boardId, id, board.name)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
      return [201, { id, name, brief: '', boards: [board] }]
    }
    if (workspaceRoute && method === 'POST' && workspaceRoute[2]) {
      const id = workspaceRoute[1]
      const name = nameFrom((await jsonBody(request)).name)
      requireRecord(getWorkspace, id)
      const board = { id: randomUUID(), workspaceId: id, name, instructions: '' }
      insertBoard.run(board.id, id, name)
      return [201, board]
    }
    if (workspaceRoute && method === 'PATCH' && !workspaceRoute[2]) {
      const patch = await jsonBody(request)
      if (Object.hasOwn(patch, 'pigments')) {
        const pigments = pigmentsFrom(patch.pigments)
        if (!setWorkspacePigments.run(JSON.stringify(pigments), workspaceRoute[1]).changes) {
          throw new RequestError(404, 'Workspace not found.')
        }
        return [200, { pigments }]
      }
      if (Object.hasOwn(patch, 'name')) {
        const name = nameFrom(patch.name)
        if (!setWorkspaceName.run(name, workspaceRoute[1]).changes) {
          throw new RequestError(404, 'Workspace not found.')
        }
        return [200, { name }]
      }
      const brief = textFrom(patch.brief)
      if (!setBrief.run(brief, workspaceRoute[1]).changes) {
        throw new RequestError(404, 'Workspace not found.')
      }
      return [200, { brief }]
    }
    if (workspaceRoute && method === 'DELETE' && !workspaceRoute[2]) {
      const id = workspaceRoute[1]
      const { boardCount } = await jsonBody(request)
      if (!Number.isSafeInteger(boardCount) || boardCount < 0) {
        throw new RequestError(400, 'Confirm the number of boards to delete.')
      }

      db.exec('BEGIN IMMEDIATE')
      try {
        if (getWorkspace.get(id)) {
          if (countWorkspaceBoards.get(id).count !== boardCount) {
            throw new RequestError(409, 'The board count changed. Review the updated count before deleting.')
          }
          deleteWorkspaceBoards.run(id)
          deleteWorkspace.run(id)
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
      return [200, {}]
    }
    if (boardRoute && method === 'DELETE' && !boardRoute[2]) {
      deleteBoard.run(boardRoute[1])
      return [200, {}]
    }
    if (boardRoute && method === 'GET' && !boardRoute[2]) {
      const board = requireRecord(getBoard, boardRoute[1])
      const stored = JSON.parse(board.scene)
      const content = Array.isArray(stored) ? { scene: stored } : stored
      return [200, { ...board, ...content }]
    }
    if (boardRoute && method === 'PATCH' && !boardRoute[2]) {
      const patch = await jsonBody(request)
      if (Object.hasOwn(patch, 'name')) {
        const name = nameFrom(patch.name)
        if (!setBoardName.run(name, boardRoute[1]).changes) {
          throw new RequestError(404, 'Board not found.')
        }
        return [200, { name }]
      }
      const instructions = textFrom(patch.instructions)
      if (!setInstructions.run(instructions, boardRoute[1]).changes) {
        throw new RequestError(404, 'Board not found.')
      }
      return [200, { instructions }]
    }
    if (boardRoute && method === 'PUT' && boardRoute[2]) {
      const { revision, scene, groups, relationships } = await jsonBody(request)
      if (!Number.isSafeInteger(revision) || revision < 0) {
        throw new RequestError(400, 'Invalid board revision.')
      }
      const elements = sceneFrom(scene, id => Boolean(hasImage.get(id)))
      const previous = JSON.parse(requireRecord(getBoard, boardRoute[1]).scene)
      let content = elements
      if (groups !== undefined) {
        const referenced = new Set(elements.map(element => element.groupId))
        const ids = new Set()
        if (!Array.isArray(groups)) {
          throw new RequestError(400, 'Invalid board groups.')
        }
        const records = groups.map(group => {
          if (!group || typeof group.id !== 'string' || !referenced.has(group.id) || ids.has(group.id)) {
            throw new RequestError(400, 'Invalid board group.')
          }
          ids.add(group.id)
          return { id: group.id, name: nameFrom(group.name) }
        })
        content = { scene: elements, groups: records }
      }
      if (relationships !== undefined) {
        content = { ...(Array.isArray(content) ? { scene: content } : content), relationships: relationshipsFrom(relationships, elements) }
      } else if (previous.relationships?.length) {
        const ids = new Set(elements.map(element => element.id))
        content = {
          ...(Array.isArray(content) ? { scene: content } : content),
          relationships: previous.relationships.filter(edge => ids.has(edge.fromElementId) && ids.has(edge.toElementId)),
        }
      }
      if (previous.importedInstructions?.length) {
        content = { ...(Array.isArray(content) ? { scene: content } : content), importedInstructions: previous.importedInstructions }
      }
      const result = setScene.run(JSON.stringify(content), boardRoute[1], revision)
      if (!result.changes) {
        requireRecord(getBoard, boardRoute[1])
        throw new RequestError(409, 'This board changed elsewhere. Your edits are still open here.')
      }
      return [200, { revision: revision + 1 }]
    }
    throw new RequestError(404, 'Endpoint not found.')
  }

  const server = createServer(async (request, response) => {
    let status
    let body
    let mediaType
    try {
      [status, body, mediaType] = await route(request)
    } catch (error) {
      status = error instanceof RequestError ? error.status : 500
      if (status === 500) {
        console.error(error)
      }
      body = { message: status === 500 ? 'Mondri could not access its local storage.' : error.message }
    }
    if (mediaType) {
      response.writeHead(status, {
        'Content-Type': mediaType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=31536000, immutable',
      })
      response.end(body)
    } else {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(body))
    }
  })
  server.once('close', () => db.close())
  return server
}

if (import.meta.main) {
  const server = createWorkspaceServer(process.env.MONDRI_DATABASE ?? '/data/mondri.sqlite')
  server.listen(Number(process.env.MONDRI_PORT ?? 3000), process.env.MONDRI_BIND ?? '0.0.0.0')
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close())
  }
}
