// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { MemberCard } from './member-card'

type Member = Parameters<typeof MemberCard>[0]['member']
const woojin = {
  id: 'woojin',
  slug: 'straykids-woojin',
  stage_name: 'Woojin',
  birthday: '1997-04-08',
  position: null,
  photo_url: 'https://x/woojin.webp',
  status: 'former',
  on_hiatus: false,
} as Member

it('un ancien membre : sa photo pâlit, son nom et sa mention se lisent', () => {
  const { container } = render(<MemberCard member={woojin} groupColorHex={null} />)
  expect(container.querySelector('img')!.closest('[class*="opacity-"]')).not.toBeNull()
  for (const text of ['Woojin', 'Former'])
    expect(screen.getByText(text).closest('[class*="opacity-"]')).toBeNull()
})
