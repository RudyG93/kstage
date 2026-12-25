import { describe, expect, it } from 'vitest'
import { eventSource } from './source'

describe('eventSource', () => {
  it('lie la page Kpop Wiki (licence) et YouTube', () => {
    const url = 'https://kpop.fandom.com/wiki/Zero_to_All#2027-01-16_seoul'
    expect(eventSource(url)).toEqual({ label: 'Kpop Wiki', href: url })
  })
  it('se tait sur un concurrent, et sur la page de toute une année', () => {
    expect(eventSource('https://kpopofficial.com/x/')).toBeNull()
    expect(
      eventSource('https://en.wikipedia.org/wiki/2026_in_South_Korean_music#2026-12-21_skz'),
    ).toBeNull()
  })
  it('se tait sur le reste', () => {
    for (const url of [
      null,
      '',
      'javascript:alert(1)',
      'http://youtu.be/x',
      'https://evil.test/',
    ]) {
      expect(eventSource(url)).toBeNull()
    }
  })
})
