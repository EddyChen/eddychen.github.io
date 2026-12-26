import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import App from './App.vue'
import router from './router'

describe('app shell', () => {
  it('mounts without error and renders a router-view', () => {
    const wrapper = mount(App, { global: { plugins: [router] } })
    expect(wrapper.find('.app-shell').exists()).toBe(true)
  })

  it('registers the five phase-1 routes', () => {
    const paths = router.getRoutes().map((r) => r.path)
    expect(paths).toEqual(
      expect.arrayContaining(['/', '/notes', '/note/:path(.*)', '/write', '/settings']),
    )
  })

  it('note route captures a multi-segment repo path (preflight ruling 2)', () => {
    expect(router.resolve('/note/dev/hello.md').name).toBe('note')
  })

  it('renders a top nav linking to write and settings (I-1)', () => {
    const wrapper = mount(App, { global: { plugins: [router] } })
    const hrefs = wrapper.findAll('nav a').map((a) => a.attributes('href') || '')
    expect(hrefs.some((h) => h.includes('/write'))).toBe(true)
    expect(hrefs.some((h) => h.includes('/settings'))).toBe(true)
  })
})