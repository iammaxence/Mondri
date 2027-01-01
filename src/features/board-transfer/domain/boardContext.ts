import type { BoardArchive } from '../../../shared/boardArchive'

function literal(value: string) {
  return value.replace(/[\\`*_{}[\]<>|]/g, '\\$&').replace(/\r?\n/g, ' ')
}

export function boardContext(archive: BoardArchive, workspaceBrief: string) {
  const { board, elements, connectors } = archive
  const names = new Map(elements.map((element, index) => [element.id, `E${index + 1} ${literal(element.name ?? element.kind)}`]))
  const assets = new Map(archive.assets.map(asset => [asset.id, asset.path]))
  const groups = new Map(archive.groups.map(group => [group.id, group.name]))
  const lines = [
    `# ${literal(board.name)}`, '',
    '## Workspace context', '', literal(workspaceBrief), '',
    '## Board instructions', '', literal(board.instructions), '',
    '## Elements', '',
  ]

  function describe(element: BoardArchive['elements'][number], title: string, indent = '') {
    const type = element.type ? literal(element.type.name) : element.kind
    lines.push(`${indent}- **${title}** (${type})${element.description ? ` — ${literal(element.description)}` : ''}`)
    for (const field of element.fields ?? []) {
      if (field.value !== null) {
        lines.push(`${indent}  - ${literal(field.name)}: ${literal(String(field.value))}`)
      }
    }
    if ('groupId' in element && element.groupId) {
      const group = groups.get(element.groupId)
      if (group) {
        lines.push(`${indent}  - Group: ${literal(group)}`)
      }
    }
    if ('frameId' in element && element.frameId) {
      lines.push(`${indent}  - Frame: ${names.get(element.frameId)}`)
    }
    if (element.kind === 'text') {
      lines.push(`${indent}  - Text: ${literal(element.text)}`)
    }
    if (element.kind === 'image') {
      lines.push(`${indent}  - Image: ${assets.get(element.assetId)}`)
    }
    if (element.kind === 'fused') {
      for (const { drawing } of element.parts) {
        describe(drawing, literal(drawing.name ?? drawing.kind), indent + '  ')
      }
    }
  }

  elements.forEach(element => describe(element, names.get(element.id)!))
  lines.push('', '## Connections', '')
  for (const connector of connectors) {
    for (const connection of connector.connections) {
      lines.push(`- ${names.get(connection.from.elementId)} → ${connection.relation} → ${names.get(connection.to.elementId)}${connection.label ? ` — ${literal(connection.label)}` : ''}`)
    }
  }
  return lines.join('\n') + '\n'
}
