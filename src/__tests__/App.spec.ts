import { describe, expect, it } from 'vitest'
import { createApp } from 'vue'
import App from '../App.vue'

describe('Mondri app shell', () => {
  it('should render the app name as the primary heading when the app mounts', () => {
    // Given
    const container = document.createElement('div')
    const app = createApp(App)
    app.mount(container)

    try {
      // Then
      expect(container.querySelector('main h1')?.textContent).toBe('Mondri')
    } finally {
      app.unmount()
    }
  })
})
