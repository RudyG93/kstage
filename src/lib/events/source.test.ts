import { describe, expect, it } from 'vitest'
import { eventSource } from './source'

describe('eventSource', () => {
  it('lie les wikis (licence) et YouTube', () => {
    const url = 'https://kpop.fandom.com/wiki/Zero_to_All#2027-01-16_seoul'
    expect(eventSource(url)).toEqual({ label: 'Kpop Wiki', href: url })
  })
  it('nomme un concurrent sans y renvoyer', () => {
    expect(eventSource('https://kpopofficial.com/x/')).toEqual({
      label: 'Kpop Official',
      href: null,
    })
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
