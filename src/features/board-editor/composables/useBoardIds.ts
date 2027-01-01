import { ref } from 'vue'

export type TakeBoardIds = (count: number) => readonly string[] | undefined
export const localBoardIds: TakeBoardIds = count => Array.from({ length: count }, () => crypto.randomUUID())

export function useBoardIds(reserve?: (count: number) => Promise<readonly string[]>) {
  const message = ref('')
  const pool: string[] = []
  let pending: Promise<void> | undefined
  let requested = 0

  function refill(count = 128) {
    if (!reserve) {
      return
    }
    requested = Math.max(requested, count)
    if (!pending) {
      pending = (async () => {
        while (pool.length < requested) {
          const batch = Math.min(10_000, requested - pool.length)
          const ids = await reserve(batch)
          if (ids.length !== batch) {
            throw new Error('Invalid board identifiers.')
          }
          pool.push(...ids)
        }
        message.value = ''
      })().catch(() => {
        message.value = 'Could not reserve board identifiers. Check local storage and try again.'
      }).finally(() => {
        pending = undefined
        requested = 0
      })
    }
  }

  const take: TakeBoardIds = (count) => {
    if (!reserve) {
      return localBoardIds(count)
    }
    if (pool.length < count) {
      message.value = 'Waiting for board identifiers. Try again in a moment.'
      refill(Math.max(128, count))
      return
    }
    const ids = pool.splice(0, count)
    if (pool.length < 24) {
      refill()
    }
    return ids
  }

  return { take, refill, message }
}
