# Functional programming

Mondri requires pure domain logic and immutable state transitions. Vue and Konva coordinate input and rendering. Keep network, storage, and other effects at those boundaries. These rules apply to new and changed feature code. [Mostly Adequate Guide to Functional Programming](https://mostly-adequate.gitbook.io/mostly-adequate-guide)

## Pure functions and immutable state

- Give domain functions explicit inputs and deterministic outputs. Read time, generate IDs, and gather browser input at the boundary, then pass the values into the calculation.
- Treat domain inputs and published state as read-only. Use `readonly` types and arrays to express that contract. Return the original value for a no-op and reuse unchanged parts of state when creating the next value.
- Keep Vue refs, Konva objects, DOM access, network calls, storage, and logging out of domain functions. Use event handlers, lifecycle hooks, or adapters to run those effects. A renderer may update its own canvas objects and transient interaction state.
- Keep calculations such as geometry, validation, undo transitions, and export transformations callable with plain TypeScript data. [Pure functions](https://mostly-adequate.gitbook.io/mostly-adequate-guide/ch03)

## Compose small transformations

- Treat functions as values. Pass a named function as a callback when the signatures match. Use a lambda when it clarifies the arguments or adapts the call.
- Use `map` for transformation, `filter` for selection, and `reduce` for accumulation when they express the operation clearly. Compose small functions through their inputs and outputs. Use intermediate names when they make a pipeline easier to read.
- Use partial application or currying when supplying configuration once creates a useful reusable function. Use point-free composition when the data flow is clear. Prefer ordinary TypeScript functions and explicit parameter and return types at domain boundaries. [First-class functions](https://mostly-adequate.gitbook.io/mostly-adequate-guide/ch02) · [Currying through type signatures](https://github.com/MostlyAdequate/mostly-adequate-guide/blob/master/SUMMARY.md#summary)

## Model absence, failure, and effects

- Use an optional type or `T | undefined` when a value can be absent. Use a discriminated union for expected failures that callers need to handle. Narrow by the discriminant and keep meaningful failure details.
- Transform successes without losing their context. Chain operations when the next step needs the previous result. Combine independent validations so users can see all errors in one pass. For independent asynchronous work, choose deliberately between failing fast and collecting every outcome.
- Validate external data on entry and convert it to domain types. Use named conversions when moving between representations. Traverse a collection when each item can fail or perform an effect and the caller needs one outcome for the collection.
- Use a fold for accumulation. Choose a neutral starting value and use an associative combine operation when results may be grouped, such as concatenating validation errors starting from an empty list.
- The book describes these patterns through `Maybe`, `Either`, functors, monads, applicatives, traversals, monoids, and `IO` or `Task` for effects. Prefer native TypeScript types, arrays, and promises when they express the contract. Use an explicit function returning a promise when an effect must be deferred until called. Adopt a stronger abstraction when it clarifies repeated composition. [Contexts and effects](https://mostly-adequate.gitbook.io/mostly-adequate-guide/ch08) · [Advanced chapters and appendices](https://github.com/MostlyAdequate/mostly-adequate-guide/blob/master/SUMMARY.md#summary)

## Example board edit

Calculate the next board from data. The Vue event handler commits the result and calls the renderer. The previous board is still available for undo.

```ts
import type { ShallowRef } from 'vue'

type Position = Readonly<{ x: number; y: number }>
type BoardElement = Readonly<{ id: string; position: Position }>
type Board = Readonly<{ elements: readonly BoardElement[] }>

function moveElement(board: Board, id: string, position: Position): Board {
  const element = board.elements.find(element => element.id === id)
  if (!element || (element.position.x === position.x && element.position.y === position.y)) {
    return board
  }

  return {
    ...board,
    elements: board.elements.map(item =>
      item.id === id ? { ...item, position: { ...position } } : item,
    ),
  }
}

function createMoveHandler(board: ShallowRef<Board>, renderBoard: (board: Board) => void) {
  return function onMove(id: string, position: Position): void {
    const current = board.value
    const next = moveElement(current, id, position)
    if (next === current) return

    board.value = next
    renderBoard(next)
  }
}
```

## Review checklist

- Does the domain function produce the same result from the same inputs?
- Are previous state and caller-owned data preserved?
- Are absence and expected failures visible in the types?
- Are effects performed by the caller or at the boundary?
- Do colocated tests cover the behavior? Test pure transformations with data. For UI behavior, drive the action through the rendered DOM. [Testing guidelines](testing.md)
