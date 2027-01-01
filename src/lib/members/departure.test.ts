import { describe, expect, it } from 'vitest'
import { fr } from '@/lib/i18n/fr'
import { ja } from '@/lib/i18n/ja'
import { createTranslate } from '@/lib/i18n/translate'
import { departure } from './departure'

describe('departure', () => {
  it('se lit dans la langue du visiteur', () => {
    const french = createTranslate('fr', fr)
    expect(departure('Left the group in May 2023', french)).toBe('A quitté le groupe en mai 2023')
    expect(departure('Left the group in 2023', french)).toBe('A quitté le groupe en 2023')
    expect(departure('Left the group in May 2023', createTranslate('ja', ja))).toBe(
      '2023年5月にグループを脱退',
    )
    expect(departure('Left the group in May 2023', createTranslate('en', null))).toBe(
      'Left the group in May 2023',
    )
  })
  it('laisse une raison écrite autrement', () => {
    const french = createTranslate('fr', fr)
    expect(departure(null, french)).toBeNull()
    expect(departure('Military service', french)).toBe('Military service')
  })
})
