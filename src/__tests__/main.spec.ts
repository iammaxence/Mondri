import { expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import App from '../app/App.vue'

vi.mock('vue', { spy: true })

it('should mount Mondri on the app element when the entry point loads', async () => {
  // Given
  const mount = vi.fn()
  vi.mocked(createApp).mockReturnValue({ mount } as unknown as ReturnType<typeof createApp>)

  // When
  await import('../main')

  // Then
  expect(createApp).toHaveBeenCalledExactlyOnceWith(App)
  expect(mount).toHaveBeenCalledExactlyOnceWith('#app')
})
