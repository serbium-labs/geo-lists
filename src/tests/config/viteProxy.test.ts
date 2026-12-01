import { describe, expect, it } from 'vitest'
import config from '../../../vite.config'

describe('Vite API proxy', () => {
  it('forwards every API namespace instead of returning the SPA document', () => {
    if (typeof config === 'function') {
      throw new Error('Expected a static Vite configuration.')
    }

    expect(config.server?.proxy).toMatchObject({
      '/api/maps': 'http://127.0.0.1:4173',
      '/api/regions': 'http://127.0.0.1:4173',
      '/api/geocoding': 'http://127.0.0.1:4173',
    })
  })
})
