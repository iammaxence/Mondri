import { describe, expect, it } from 'vitest'
import { findEntries } from '../finder'

const first = { id: 'one', workspaceId: 'alpha', name: 'Architecture', instructions: '' }
const second = { id: 'two', workspaceId: 'beta', name: 'Architecture', instructions: '' }
const alpha = { id: 'alpha', name: 'Alpha project', brief: '', boards: [first] }
const beta = { id: 'beta', name: 'Beta', brief: '', boards: [second] }
const workspaces = [alpha, beta]

describe('Workspace finder', () => {
  it('should distinguish matching boards by their workspace when board names are shared', () => {
    // Given
    const query = '  ARCH  '

    // When
    const results = findEntries(workspaces, query)

    // Then
    expect(results).toEqual([
      { kind: 'board', entry: first, workspaceName: alpha.name },
      { kind: 'board', entry: second, workspaceName: beta.name },
    ])
  })

  it('should include the workspace and its boards when a query matches the workspace name', () => {
    // Given
    const query = 'alpha'

    // When
    const results = findEntries(workspaces, query)

    // Then
    expect(results).toEqual([
      { kind: 'workspace', entry: alpha },
      { kind: 'board', entry: first, workspaceName: alpha.name },
    ])
  })

  it('should return an empty result when the query matches no name', () => {
    // Given
    const query = 'missing'

    // When
    const results = findEntries(workspaces, query)

    // Then
    expect(results).toEqual([])
  })
})
