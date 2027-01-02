import { expect, it } from 'vitest'
import { republishedClips } from './clip-days'
import { songTitleKey } from './song-key'

const clip = (title: string, start_at: string, video = title) => ({
  id: title,
  title,
  start_at,
  source_url: `https://www.youtube.com/watch?v=${video.padEnd(11, '0')}`,
})
const movedTo = (...[clips, scan, artist]: Parameters<typeof republishedClips>) =>
  republishedClips(clips, scan, artist).map(({ id, day }) => [id, day])

it('un clip que le wiki cite reprend le jour de son disque', () => {
  const clips = [
    clip("SHINee 샤이니 '누난 너무 예뻐 (Replay)' MV", '2011-06-02T05:00:00Z', 'replay'),
    // Sorti trois mois après l'album, il garde le sien.
    clip("SHINee 샤이니 '산소 같은 너' MV", '2008-11-20T05:00:00Z', 'oxygen'),
    clip("[Special] SHINee 'Replay' Self MV", '2020-05-25T09:00:00Z', 'self'),
  ]
  const days = new Map([
    ['replay00000', '2008-05-22'],
    ['oxygen00000', '2008-08-29'],
    ['self0000000', '2008-05-22'],
  ])
  expect(movedTo(clips, { days, songs: new Map() }, 'SHINee')).toEqual([
    [clips[0].id, '2008-05-22'],
  ])
})

it('la chanson suffit quand toute une chaîne a été republiée, pas pour un clip seul', () => {
  const songs = new Map([
    [songTitleKey('사랑앓이'), '2007-06-05'],
    [songTitleKey('천둥'), '2007-06-05'],
    [songTitleKey('바래'), '2009-07-16'],
  ])
  const batch = [
    clip('FTISLAND (FT아일랜드)  - 사랑앓이 M/V', '2017-05-15T05:00:00Z'),
    clip('FTISLAND (FT아일랜드) - 천둥 M/V', '2017-05-15T05:10:00Z'),
    clip('FTISLAND (FT아일랜드) - 바래 M/V', '2017-05-16T05:00:00Z'),
  ]
  const scan = { days: new Map(), songs }
  expect(movedTo(batch, scan, 'FTISLAND').map(([, day]) => day)).toEqual([...songs.values()])
  const korean = batch.map((one) => ({ ...one, title: `${one.title} (KR ver.)` }))
  expect(movedTo(korean, scan, 'FTISLAND')).toEqual([])
  // ATEEZ a tourné un second clip pour « THANK U », sept ans après.
  expect(movedTo(batch.slice(0, 2), scan, 'FTISLAND')).toEqual([])
})
