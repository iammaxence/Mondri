import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { strToU8, zipSync } from 'fflate'
import { createWorkspaceServer } from '../src/workspaces.js'

async function openServer(filename) {
  const server = createWorkspaceServer(filename)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = `http://127.0.0.1:${server.address().port}/api`
  return {
    close: () => new Promise(resolve => server.close(resolve)),
    raw: (path, options) => fetch(url + path, options),
    async request(path, method = 'GET', data) {
      const result = await fetch(url + path, {
        method,
        headers: data && { 'Content-Type': 'application/json' },
        body: data && JSON.stringify(data),
      })
      return { status: result.status, body: await result.json() }
    },
  }
}

const archivePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4//8/AAX+Av5Y8msOAAAAAElFTkSuQmCC', 'base64')
const archiveBoard = {
  schemaVersion: 1,
  board: { id: 'old-board', name: 'Imported board', instructions: 'Keep the connector direction.' },
  elements: [
    { id: 'first', kind: 'rectangle', position: { x: 25, y: 40 }, size: { width: 140, height: 75 }, rotation: 30, groupId: 'original-group' },
    { id: 'second', kind: 'image', position: { x: 200, y: 40 }, size: { width: 80, height: 60 }, assetId: 'original-image' },
    { id: 'third', kind: 'text', position: { x: 360, y: 50 }, size: { width: 160, height: 20 }, text: 'Notes', fontSize: 16, alignment: 'left' },
  ],
  connectors: [{ id: 'original-connector', kind: 'connector', connections: [
    { from: { elementId: 'first', side: 'right' }, to: { elementId: 'second', side: 'left' }, relation: 'writes' },
    { from: { elementId: 'first', side: 'right' }, to: { elementId: 'second', side: 'left' }, relation: 'reads' },
    { from: { elementId: 'second', side: 'right' }, to: { elementId: 'third', side: 'top' }, relation: 'calls' },
  ] }],
  groups: [{ id: 'original-group', name: 'Design' }],
  assets: [{ id: 'original-image', path: 'assets/image.png', mediaType: 'image/png' }],
}

function archiveBytes(board = archiveBoard, images = { 'assets/image.png': archivePng }, preview = archivePng) {
  return zipSync({
    'board.json': strToU8(JSON.stringify(board)),
    'context.md': strToU8('# Context'),
    'preview.png': preview,
    ...images,
  })
}

test('should preserve rotation, grouped connections and image bytes when an inspected archive is imported', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Transfer' })
    const path = `/workspaces/${workspace.id}/board-import`
    const options = { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: archiveBytes() }

    // When
    const preview = await api.raw(path + '/preview', options)
    const before = await api.request('/workspaces')
    const imported = await api.raw(path, options)
    const withInstructions = await api.raw(path + '?applyInstructions=true', options)

    // Then
    assert.equal(preview.status, 200)
    assert.deepEqual(await preview.json(), {
      name: 'Imported board', elements: 3, connections: 3, images: 1, instructions: archiveBoard.board.instructions,
    })
    assert.equal(before.body[0].boards.length, 1)
    assert.equal(imported.status, 201)
    const { id } = await imported.json()
    const { body: board } = await api.request(`/boards/${id}`)
    assert.equal(board.instructions, '')
    assert.deepEqual(board.importedInstructions, [archiveBoard.board.instructions])
    assert.equal(withInstructions.status, 201)
    assert.equal((await withInstructions.json()).instructions, archiveBoard.board.instructions)
    const [first, second, third] = board.scene
    assert.notEqual(first.id, 'first')
    assert.deepEqual([first.x, first.y, first.width, first.height, first.rotation], [25, 40, 140, 75, 30])
    assert.equal(first.groupId, board.groups[0].id)
    assert.notEqual(second.assetId, 'original-image')
    assert.deepEqual(board.relationships.map(edge => [edge.fromElementId, edge.toElementId, edge.kind, edge.fromSide, edge.toSide]), [
      [first.id, second.id, 'writes', 'right', 'left'], [first.id, second.id, 'reads', 'right', 'left'],
      [second.id, third.id, 'calls', 'right', 'top'],
    ])
    assert.equal(board.relationships[0].connectorId, board.relationships[1].connectorId)
    const image = await api.raw(`/board-images/${second.assetId}`)
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), archivePng)
    const saved = await api.request(`/boards/${id}/scene`, 'PUT', {
      revision: board.revision, scene: board.scene, groups: board.groups, relationships: board.relationships,
    })
    assert.equal(saved.status, 200)
    const reloaded = await api.request(`/boards/${id}`)
    assert.deepEqual(reloaded.body.importedInstructions, board.importedInstructions)
    assert.deepEqual(reloaded.body.relationships, board.relationships)
  } finally {
    await api.close()
  }
})

test('should leave the workspace unchanged when the archive fails validation', async () => {
  // Given
  const directory = await mkdtemp(join(tmpdir(), 'mondri-board-import-'))
  const filename = join(directory, 'mondri.sqlite')
  const api = await openServer(filename)
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Transfer' })
    const unknownField = { ...archiveBoard, unknown: true }
    const missingDestination = { ...archiveBoard, elements: archiveBoard.elements.slice(0, 2) }
    const truncated = archivePng.subarray(0, 33)
    const cases = [
      archiveBytes(unknownField), archiveBytes(missingDestination), archiveBytes(archiveBoard, {}),
      archiveBytes(archiveBoard, { 'assets/image.png': strToU8('not an image') }),
      archiveBytes(archiveBoard, { 'assets/image.png': truncated }),
      archiveBytes(archiveBoard, undefined, truncated),
      archiveBytes(archiveBoard, { 'assets/image.png': archivePng, 'unexpected.txt': strToU8('extra file') }),
    ]

    // When
    const rejected = await Promise.all(cases.map(body =>
      api.raw(`/workspaces/${workspace.id}/board-import`, {
        method: 'POST', headers: { 'Content-Type': 'application/zip' }, body,
      }),
    ))

    // Then
    assert.deepEqual(rejected.map(response => response.status), Array(cases.length).fill(400))
    const db = new DatabaseSync(filename, { readOnly: true })
    try {
      assert.equal(db.prepare('SELECT count(*) AS count FROM boards').get().count, 1)
      assert.equal(db.prepare('SELECT count(*) AS count FROM board_images').get().count, 0)
    } finally {
      db.close()
    }
  } finally {
    await api.close()
    await rm(directory, { recursive: true, force: true })
  }
})

test('should restore imported image bytes and resized bounds when the server restarts', async () => {
  // Given
  const directory = await mkdtemp(join(tmpdir(), 'mondri-images-'))
  const database = join(directory, 'mondri.sqlite')
  let api = await openServer(database)
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'References' })
    const boardPath = `/boards/${workspace.boards[0].id}`
    const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0c0AAAAASUVORK5CYII=', 'base64')
    const upload = await api.raw('/board-images', { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: bytes })
    assert.equal(upload.status, 201)
    const { id } = await upload.json()
    const image = { id: 'reference', kind: 'image', assetId: id, x: 0, y: 0, width: 120, height: 120 }
    assert.equal((await api.request(boardPath + '/scene', 'PUT', { revision: 0, scene: [image] })).status, 200)

    // When
    await api.close()
    api = await openServer(database)

    // Then
    const { body: board } = await api.request(boardPath)
    assert.deepEqual(board.scene, [image])
    const restored = await api.raw(`/board-images/${id}`)
    assert.equal(restored.headers.get('content-type'), 'image/png')
    assert.deepEqual(Buffer.from(await restored.arrayBuffer()), bytes)
  } finally {
    await api.close()
    await rm(directory, { recursive: true, force: true })
  }
})

test('should restore workspace context and isolated drawings when the server restarts', async () => {
  // Given
  const directory = await mkdtemp(join(tmpdir(), 'mondri-storage-'))
  const database = join(directory, 'mondri.sqlite')
  let api = await openServer(database)

  try {
    const { status, body: a } = await api.request('/workspaces', 'POST', { name: 'Alpha' })
    assert.equal(status, 201)
    const { body: b } = await api.request('/workspaces', 'POST', { name: 'Beta' })
    const { body: second } = await api.request(`/workspaces/${a.id}/boards`, 'POST', { name: 'Architecture' })
    const drawing = [
      { id: 'shape', kind: 'circle', x: 10, y: 20, width: 96, height: 96, rotation: 30 },
      { id: 'oval', kind: 'ellipse', x: 20, y: 9, width: 132, height: 70, rotation: 25, background: '#2a3050', borderColor: '#efb92f', borderWidth: 5.5 },
      { id: 'decision', kind: 'diamond', x: -40, y: 19, width: 120, height: 70, rotation: 15, background: null, cornerRadius: 8 },
      { id: 'pencil', kind: 'stroke', x: -8, y: 60, strokeWidth: 37.5, rotation: -45, color: '#2047d6', points: [{ x: 0, y: 0 }, { x: 30, y: -20 }] },
      {
        id: 'fused', kind: 'fused', name: 'Diagram', x: 30, y: 50, width: 140, height: 80, contentWidth: 70, contentHeight: 40,
        parts: [
          { drawing: { id: 'box', kind: 'rectangle', x: 0, y: 0, width: 30, height: 20, background: '#ffffff' }, transform: [1, 0, 0, 1, 0, 0] },
          { drawing: { id: 'label', kind: 'text', x: 30, y: 0, width: 40, height: 40, fontSize: 16, alignment: 'center', text: 'Task' }, transform: [1, 0, 0, 1, 0, 0] },
        ],
      },
    ]
    await api.request(`/workspaces/${a.id}`, 'PATCH', { brief: 'Workspace context' })
    await api.request(`/boards/${second.id}`, 'PATCH', { instructions: 'Board context' })
    assert.equal((await api.request(`/boards/${second.id}/scene`, 'PUT', { revision: 0, scene: drawing })).status, 200)

    // When
    await api.close()
    api = await openServer(database)

    // Then
    const { body: catalog } = await api.request('/workspaces')
    assert.deepEqual(catalog.map(workspace => workspace.name), ['Alpha', 'Beta'])
    assert.equal(catalog[0].brief, 'Workspace context')
    assert.deepEqual(catalog[0].boards.map(board => board.name), ['Untitled board', 'Architecture'])
    const { body: saved } = await api.request(`/boards/${second.id}`)
    assert.equal(saved.instructions, 'Board context')
    assert.deepEqual(saved.scene, drawing)
    assert.deepEqual((await api.request(`/boards/${b.boards[0].id}`)).body.scene, [])
  } finally {
    await api.close()
    await rm(directory, { recursive: true, force: true })
  }
})

test('should preserve the saved scene when a stale revision is submitted', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Test' })
    const path = `/boards/${workspace.boards[0].id}`
    const scene = [{ id: 'shape', kind: 'rectangle', x: 12, y: 18, width: 144, height: 96 }]
    await api.request(path + '/scene', 'PUT', { revision: 0, scene })

    // When
    const stale = await api.request(path + '/scene', 'PUT', { revision: 0, scene: [] })

    // Then
    assert.equal(stale.status, 409)
    assert.deepEqual((await api.request(path)).body.scene, scene)
  } finally {
    await api.close()
  }
})

test('should keep a workspace when its board count no longer matches the confirmation', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Test' })
    const path = `/workspaces/${workspace.id}`
    await api.request(path + '/boards', 'POST', { name: 'Second board' })

    // When
    const result = await api.request(path, 'DELETE', { boardCount: 1 })

    // Then
    assert.equal(result.status, 409)
    const { body: catalog } = await api.request('/workspaces')
    assert.equal(catalog[0].boards.length, 2)
  } finally {
    await api.close()
  }
})

test('should remove only the requested board when deleting the last board in a workspace', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Test' })
    const path = `/boards/${workspace.boards[0].id}`

    // When
    const result = await api.request(path, 'DELETE')

    // Then
    assert.equal(result.status, 200)
    assert.equal((await api.request(path)).status, 404)
    const { body: catalog } = await api.request('/workspaces')
    assert.deepEqual(catalog, [{ ...workspace, boards: [] }])
  } finally {
    await api.close()
  }
})

test('should remove all of a workspace’s boards when deletion is confirmed with the current count', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Test' })
    const path = `/workspaces/${workspace.id}`
    const { body: second } = await api.request(path + '/boards', 'POST', { name: 'Second board' })
    const { body: retained } = await api.request('/workspaces', 'POST', { name: 'Retained' })
    assert.equal((await api.request(path, 'PATCH', { pigments: ['yellow'] })).status, 200)

    // When
    const result = await api.request(path, 'DELETE', { boardCount: 2 })

    // Then
    assert.equal(result.status, 200)
    assert.equal((await api.request(`/boards/${workspace.boards[0].id}`)).status, 404)
    assert.equal((await api.request(`/boards/${second.id}`)).status, 404)
    assert.deepEqual((await api.request('/workspaces')).body, [retained])
  } finally {
    await api.close()
  }
})

test('should preserve board content and revision when renaming a board and its workspace', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Before' })
    const workspacePath = `/workspaces/${workspace.id}`
    const boardPath = `/boards/${workspace.boards[0].id}`
    const scene = [{ id: 'shape', kind: 'rectangle', x: 10, y: 20, width: 144, height: 96 }]
    await api.request(workspacePath, 'PATCH', { brief: 'Workspace context' })
    await api.request(boardPath, 'PATCH', { instructions: 'Board context' })
    await api.request(boardPath + '/scene', 'PUT', { revision: 0, scene })

    // When
    await api.request(workspacePath, 'PATCH', { name: 'After' })
    await api.request(boardPath, 'PATCH', { name: 'Data flow' })

    // Then
    const { body: board } = await api.request(boardPath)
    assert.equal(board.name, 'Data flow')
    assert.equal(board.revision, 1)
    assert.equal(board.instructions, 'Board context')
    assert.deepEqual(board.scene, scene)
    const { body: catalog } = await api.request('/workspaces')
    assert.equal(catalog[0].name, 'After')
    assert.equal(catalog[0].brief, 'Workspace context')
    assert.equal(catalog[0].boards[0].name, 'Data flow')
  } finally {
    await api.close()
  }
})

test('should preserve a legacy workspace and its ordered pigments when the database restarts', async () => {
  // Given
  const directory = await mkdtemp(join(tmpdir(), 'mondri-identity-'))
  const database = join(directory, 'mondri.sqlite')
  const legacy = new DatabaseSync(database)
  legacy.exec(`
    CREATE TABLE workspaces (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, brief TEXT NOT NULL DEFAULT ''
    ) STRICT;
    INSERT INTO workspaces VALUES ('legacy', 'Existing workspace', 'Project brief');
  `)
  legacy.close()
  let api = await openServer(database)

  try {
    const { body: original } = await api.request('/workspaces')
    assert.deepEqual(original, [{ id: 'legacy', name: 'Existing workspace', brief: 'Project brief', boards: [] }])
    const pigments = ['yellow', 'red']
    assert.deepEqual(await api.request('/workspaces/legacy', 'PATCH', { pigments }), {
      status: 200, body: { pigments },
    })

    // When
    await api.close()
    api = await openServer(database)

    // Then
    const { body: restored } = await api.request('/workspaces')
    assert.deepEqual(restored, [{ ...original[0], pigments }])
  } finally {
    await api.close()
    await rm(directory, { recursive: true, force: true })
  }
})

test('should keep the saved identity when a workspace update includes invalid pigments', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Project' })
    const path = `/workspaces/${workspace.id}`
    await api.request(path, 'PATCH', { pigments: ['red'] })

    // When
    const invalid = await Promise.all([[], ['yellow', 'yellow'], ['green']].map(pigments =>
      api.request(path, 'PATCH', { pigments }),
    ))

    // Then
    assert.deepEqual(invalid.map(result => result.status), [400, 400, 400])
    const { body: catalog } = await api.request('/workspaces')
    assert.deepEqual(catalog[0].pigments, ['red'])
  } finally {
    await api.close()
  }
})

test('should restore text with its size and alignment when a board reloads', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Text' })
    const path = `/boards/${workspace.boards[0].id}`
    const scene = [{
      id: 'label', kind: 'text', x: 80, y: -15, width: 240, height: 75, rotation: 12,
      text: 'API\nGateway', fontSize: 30, alignment: 'center',
    }]
    assert.equal((await api.request(path + '/scene', 'PUT', { revision: 0, scene })).status, 200)

    // When
    const { body: board } = await api.request(path)

    // Then
    assert.deepEqual(board.scene, scene)
  } finally {
    await api.close()
  }
})

test('should restore the frame preset and member reference when a board reloads', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Slides' })
    const path = `/boards/${workspace.boards[0].id}`
    const scene = [
      { id: 'box', kind: 'rectangle', x: 10, y: 20, width: 40, height: 40, frameId: 'slide' },
      { id: 'detached', kind: 'rectangle', x: 50, y: 20, width: 40, height: 40, frameId: null },
      { id: 'slide', kind: 'frame', preset: 'slide-wide', name: 'Opening', showName: false, x: 0, y: 0, width: 1280, height: 720, background: '#c9e8ff' },
      { id: 'notes', kind: 'frame', preset: 'free', x: 1400, y: 0, width: 100, height: 100, background: null },
    ]

    // When
    const saved = await api.request(path + '/scene', 'PUT', { revision: 0, scene, groups: [] })

    // Then
    assert.equal(saved.status, 200)
    const { body: board } = await api.request(path)
    assert.deepEqual(board.scene, scene)
  } finally {
    await api.close()
  }
})


test('should restore group membership for shapes, strokes and text when the board is reloaded', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Groups' })
    const path = `/boards/${workspace.boards[0].id}`
    const scene = [
      { id: 'box', kind: 'rectangle', x: 0, y: 0, width: 40, height: 40, groupId: 'diagram' },
      { id: 'ink', kind: 'stroke', x: 20, y: 20, strokeWidth: 3, color: '#18181b', points: [{ x: 0, y: 0 }], groupId: 'diagram' },
      { id: 'label', kind: 'text', x: 15, y: 30, width: 200, height: 20, text: 'API', fontSize: 16, alignment: 'left', groupId: 'diagram' },
    ]
    assert.equal((await api.request(path + '/scene', 'PUT', { revision: 0, scene })).status, 200)

    // When
    const { body: board } = await api.request(path)

    // Then
    assert.deepEqual(board.scene, scene)
  } finally {
    await api.close()
  }
})

test('should preserve element and group names when a legacy scene is saved with names', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Named groups' })
    const path = `/boards/${workspace.boards[0].id}`
    const old = [
      { id: 'a', kind: 'rectangle', x: 0, y: 0, width: 40, height: 40, groupId: 'diagram' },
      { id: 'b', kind: 'circle', x: 60, y: 0, width: 40, height: 40, groupId: 'diagram' },
    ]
    await api.request(path + '/scene', 'PUT', { revision: 0, scene: old })
    const { body: legacy } = await api.request(path)
    const scene = legacy.scene.map((element, index) => ({ ...element, name: ['Gateway', 'Database'][index] }))
    const groups = [{ id: 'diagram', name: 'Backend' }]

    // When
    const saved = await api.request(path + '/scene', 'PUT', { revision: legacy.revision, scene, groups })

    // Then
    assert.equal(saved.status, 200)
    const { body: board } = await api.request(path)
    assert.deepEqual(board.scene, scene)
    assert.deepEqual(board.groups, groups)
  } finally {
    await api.close()
  }
})

test('should preserve reciprocal and longer loops when a board is saved and reloaded', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Connections' })
    const path = '/boards/' + workspace.boards[0].id
    const scene = ['ui', 'api', 'db'].map(id => ({ id, kind: 'rectangle', x: 0, y: 0, width: 96, height: 96 }))
    const relationships = [
      { id: 'first', kind: 'precedes', fromElementId: 'ui', toElementId: 'api', fromSide: 'right', toSide: 'bottom', label: 'Calls' },
      { id: 'second', kind: 'precedes', fromElementId: 'api', toElementId: 'db' },
      { id: 'return', kind: 'precedes', fromElementId: 'api', toElementId: 'ui' },
      { id: 'feedback', kind: 'precedes', fromElementId: 'db', toElementId: 'ui' },
    ]
    assert.equal((await api.request(path)).body.relationships, undefined)

    // When
    const saved = await api.request(path + '/scene', 'PUT', { revision: 0, scene, relationships })
    const reloaded = await api.request(path)

    // Then
    assert.equal(saved.status, 200)
    assert.deepEqual(reloaded.body.relationships, relationships)
  } finally {
    await api.close()
  }
})

test('should reject duplicate arrows in the same direction when board relationships are saved', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Connections' })
    const path = '/boards/' + workspace.boards[0].id
    const scene = ['a', 'b'].map(id => ({ id, kind: 'rectangle', x: 0, y: 0, width: 96, height: 96 }))
    const relationships = ['first', 'duplicate'].map(id => ({
      id, kind: 'precedes', fromElementId: 'a', toElementId: 'b',
    }))

    // When
    const result = await api.request(path + '/scene', 'PUT', { revision: 0, scene, relationships })

    // Then
    assert.equal(result.status, 400)
    assert.match(result.body.message, /Duplicate/)
    assert.equal((await api.request(path)).body.revision, 0)
  } finally {
    await api.close()
  }
})

test('should restore reusable types and existing element values when a type is revised and the storage restarts', async () => {
  // Given
  const directory = await mkdtemp(join(tmpdir(), 'mondri-types-'))
  const database = join(directory, 'mondri.sqlite')
  let api = await openServer(database)
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Architecture' })
    const { body: type, status } = await api.request('/element-types', 'POST', {
      name: 'Database',
      fields: [{ id: 'replicas', name: 'Replicas', kind: 'number' }],
    })
    assert.equal(status, 201)
    const boardPath = `/boards/${workspace.boards[0].id}`
    const metadata = {
      notes: 'Stores project records.',
      type: { id: type.id, name: type.name },
      fields: [
        { ...type.fields[0], value: 0 },
        { id: 'public', name: 'Public', kind: 'boolean', value: false },
        { id: 'docs', name: 'Docs', kind: 'url', value: 'https://example.org/database' },
        { id: 'schema', name: 'Schema', kind: 'text', value: 'main' },
      ],
    }
    const scene = [{ id: 'db', kind: 'rectangle', x: 0, y: 0, width: 120, height: 80, name: 'Storage', metadata }]
    assert.equal((await api.request(boardPath + '/scene', 'PUT', { revision: 0, scene })).status, 200)

    // When
    const revised = { name: 'Relational database', fields: [{ id: 'schema', name: 'Schema', kind: 'text' }] }
    assert.equal((await api.request('/element-types/' + type.id, 'PUT', revised)).status, 200)
    await api.close()
    api = await openServer(database)

    // Then
    assert.deepEqual((await api.request('/element-types')).body, [{ id: type.id, ...revised }])
    assert.deepEqual((await api.request(boardPath)).body.scene, scene)
  } finally {
    await api.close()
    await rm(directory, { recursive: true, force: true })
  }
})

test('should keep the saved scene when metadata has an invalid field value', async () => {
  // Given
  const api = await openServer(':memory:')
  try {
    const { body: workspace } = await api.request('/workspaces', 'POST', { name: 'Metadata' })
    const path = `/boards/${workspace.boards[0].id}`
    const element = { id: 'db', kind: 'rectangle', x: 0, y: 0, width: 120, height: 80 }
    assert.equal((await api.request(path + '/scene', 'PUT', { revision: 0, scene: [element] })).status, 200)

    // When
    const metadata = { notes: '', fields: [{ id: 'number', name: 'Port', kind: 'number', value: '5432' }] }
    const attempt = await api.request(path + '/scene', 'PUT', { revision: 1, scene: [{ ...element, metadata }] })

    // Then
    assert.equal(attempt.status, 400)
    assert.deepEqual((await api.request(path)).body.scene, [element])
  } finally {
    await api.close()
  }
})
