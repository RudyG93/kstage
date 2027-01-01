import { describe, it, expect } from 'vitest'
import {
  buildComebackNotifications,
  type ComebackEvent,
  type ComebackSubscription,
} from './comebacks'

// now = 2026-06-09T03:00:00Z → KST 2026-06-09T12:00 → jour KST "2026-06-09".
const NOW = new Date('2026-06-09T03:00:00Z')

const sub = (userId: string): ComebackSubscription => ({
  userId,
  endpoint: `ep-${userId}`,
  p256dh: 'p',
  auth: 'a',
})

const ev = (over: Partial<ComebackEvent> = {}): ComebackEvent => ({
  id: 'e1',
  groupId: 'g1',
  groupName: 'aespa',
  title: 'Whiplash',
  type: 'mv',
  startAt: '2026-06-09T01:00:00Z', // KST 10:00 : sorti il y a deux heures
  status: 'confirmed',
  url: '/mv/aespa-whiplash',
  ...over,
})

const follow = (userId: string, groupId: string) => ({ userId, groupId })

describe('buildComebackNotifications', () => {
  it('day_of : une fois l’heure passée', () => {
    const [m] = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev()],
      new Set(),
      NOW,
    )
    expect(m.record.kind).toBe('day_of')
    expect(m.payload).toEqual({
      title: '🔥 Out now: aespa — Whiplash',
      tag: 'comeback-e1',
      body: 'Just dropped — go watch',
      // ?src=push = attribution des ouvertures ; le SW matche
      // les onglets par pathname, le param ne casse pas le focus.
      url: '/mv/aespa-whiplash?src=push',
      // Le buzz du remplacement est réservé aux comebacks (le digest se
      // remplace en silence) ; l'horodatage = l'EVENT, pas l'envoi.
      renotify: true,
      timestamp: Date.parse('2026-06-09T01:00:00Z'),
    })
  })

  it('dans la langue de l’abonné', () => {
    const [m] = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev()],
      new Set(),
      NOW,
      undefined,
      undefined,
      new Map([['u1', 'fr']]),
    )
    expect(m.payload.title).toBe('🔥 C’est sorti\u00a0: aespa — Whiplash')
  })

  const songsSaid = (events: ComebackEvent[], off: string[] = []) =>
    buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1'), follow('u1', 'g2')],
      events,
      new Set(),
      NOW,
      new Map([['u1', new Set(off)]]),
    ).map(({ record }) => record.eventId)

  it('un comeback, un message : le clip, sans l’album du même jour', () => {
    const album = ev({ id: 'album', type: 'release', title: 'The Album', status: 'tentative' })
    expect(songsSaid([album, ev()])).toEqual(['e1'])
    // Qui a coupé les clips garde l'album.
    expect(songsSaid([album, ev()], ['mv'])).toEqual(['album'])
    // Le clip d'un autre groupe n'y change rien.
    expect(songsSaid([album, ev({ id: 'other', groupId: 'g2', title: 'Else' })])).toEqual([
      'album',
      'other',
    ])
  })

  it('une chanson à plusieurs, une fois', () => {
    const single = (id: string, groupId: string) =>
      ev({ id, groupId, type: 'release', title: 'Lowkey' })
    expect(songsSaid([single('a', 'g1'), single('b', 'g2')])).toEqual(['a'])
  })

  it('visuels par artiste : iconUrl/imageUrl de l’event alimentent icon/image du payload', () => {
    const [m] = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev({ iconUrl: 'https://i.scdn.co/image/abc', imageUrl: 'https://cdn/x/landscape.jpg' })],
      new Set(),
      NOW,
    )
    expect(m.payload.icon).toBe('https://i.scdn.co/image/abc')
    expect(m.payload.image).toBe('https://cdn/x/landscape.jpg')
    // Sans visuels : pas de champs (le SW retombe sur l'icône app).
    const [plain] = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev()],
      new Set(),
      NOW,
    )
    expect(plain.payload.icon).toBeUndefined()
    expect(plain.payload.image).toBeUndefined()
  })

  it('day_before : event dont le jour KST = demain', () => {
    const [m] = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev({ startAt: '2026-06-10T05:00:00Z' })], // KST 2026-06-10
      new Set(),
      NOW,
    )
    expect(m.record.kind).toBe('day_before')
    expect(m.payload.title).toBe('⏳ Tomorrow: aespa — Whiplash')
  })

  it("pas de kind 'announced' : un event futur lointain n'émet RIEN, même tout juste ajouté", () => {
    // Budget notifs : l'annonce vit dans le digest, le push est
    // réservé aux échéances J-1 / jour J.
    const messages = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev({ startAt: '2026-06-15T05:00:00Z' })],
      new Set(),
      NOW,
    )
    expect(messages).toEqual([])
  })

  it('contrat tentative : day_of émis (jour connu), aucun payload ne cite une heure', () => {
    // Une date sans heure (tentative, minuit KST technique) ne
    // déclenche jamais d'alerte à heure précise. Les kinds jour existants sont
    // légitimes ; leur copy ne doit contenir AUCUNE heure.
    const [m] = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      // minuit KST = 15:00 UTC la veille (jour KST 2026-06-09 = aujourd'hui)
      [ev({ status: 'tentative', startAt: '2026-06-08T15:00:00Z' })],
      new Set(),
      NOW,
    )
    expect(m.record.kind).toBe('day_of')
    expect(m.payload.title).not.toMatch(/\d{1,2}:\d{2}/)
    expect(m.payload.body).not.toMatch(/\d{1,2}:\d{2}/)
  })

  it('idempotence : un trigger déjà envoyé est ignoré', () => {
    const already = new Set(['u1:e1:day_of'])
    const messages = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev()],
      already,
      NOW,
    )
    expect(messages).toEqual([])
  })

  it('ciblage : seuls les abonnés qui suivent le groupe sont notifiés', () => {
    const messages = buildComebackNotifications(
      [sub('u1'), sub('u2')],
      [follow('u1', 'g1'), follow('u2', 'g2')],
      [ev({ groupId: 'g1' })],
      new Set(),
      NOW,
    )
    expect(messages.map((m) => m.subscription.userId)).toEqual(['u1'])
  })

  it('abonné sans follow : aucun message', () => {
    const messages = buildComebackNotifications([sub('u1')], [], [ev()], new Set(), NOW)
    expect(messages).toEqual([])
  })

  it('prefs : type mv désactivé → pas de push mv, release passe', () => {
    const disabled = new Map([['u1', new Set(['mv'])]])
    const messages = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev({ id: 'e-mv', type: 'mv' }), ev({ id: 'e-rel', type: 'release' })],
      new Set(),
      NOW,
      disabled,
    )
    expect(messages.map((m) => m.record.eventId)).toEqual(['e-rel'])
  })

  it("prefs : la désactivation d'un user n'affecte pas les autres", () => {
    const disabled = new Map([['u1', new Set(['mv'])]])
    const messages = buildComebackNotifications(
      [sub('u1'), sub('u2')],
      [follow('u1', 'g1'), follow('u2', 'g1')],
      [ev()],
      new Set(),
      NOW,
      disabled,
    )
    expect(messages.map((m) => m.subscription.userId)).toEqual(['u2'])
  })

  it('prefs : sans map → comportement historique (tout passe)', () => {
    const withMap = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev()],
      new Set(),
      NOW,
      new Map(),
    )
    const without = buildComebackNotifications(
      [sub('u1')],
      [follow('u1', 'g1')],
      [ev()],
      new Set(),
      NOW,
    )
    expect(withMap).toEqual(without)
    expect(without).toHaveLength(1)
  })

  describe('gate de confiance', () => {
    it('candidate : JAMAIS notifié, quels que soient status et source', () => {
      for (const over of [
        { status: 'confirmed', sourceType: 'youtube_api' },
        { status: 'confirmed', sourceType: 'kpopofficial' },
        { status: 'tentative', sourceType: null },
      ]) {
        const messages = buildComebackNotifications(
          [sub('u1')],
          [follow('u1', 'g1')],
          [ev({ confidence: 'candidate', ...over })],
          new Set(),
          NOW,
        )
        expect(messages).toEqual([])
      }
    })

    it('monitored : tentative + source non-youtube exclu', () => {
      const messages = buildComebackNotifications(
        [sub('u1')],
        [follow('u1', 'g1')],
        [ev({ confidence: 'monitored', status: 'tentative', sourceType: 'wikipedia' })],
        new Set(),
        NOW,
      )
      expect(messages).toEqual([])
    })

    it('monitored : confirmed inclus ; tentative + youtube_api inclus', () => {
      const confirmed = buildComebackNotifications(
        [sub('u1')],
        [follow('u1', 'g1')],
        [ev({ confidence: 'monitored', status: 'confirmed', sourceType: 'kpopofficial' })],
        new Set(),
        NOW,
      )
      expect(confirmed).toHaveLength(1)
      const youtube = buildComebackNotifications(
        [sub('u1')],
        [follow('u1', 'g1')],
        [ev({ confidence: 'monitored', status: 'tentative', sourceType: 'youtube_api' })],
        new Set(),
        NOW,
      )
      expect(youtube).toHaveLength(1)
    })

    it('verified / champ absent : comportement historique', () => {
      const verified = buildComebackNotifications(
        [sub('u1')],
        [follow('u1', 'g1')],
        [ev({ confidence: 'verified', status: 'tentative' })],
        new Set(),
        NOW,
      )
      expect(verified).toHaveLength(1)
      const absent = buildComebackNotifications(
        [sub('u1')],
        [follow('u1', 'g1')],
        [ev()],
        new Set(),
        NOW,
      )
      expect(absent).toHaveLength(1)
    })
  })

  describe('les jours de l’abonné', () => {
    /** Chaque passage du robot, 20 h 50 à Séoul, et ce que reçoit quelqu'un de ce fuseau. */
    const received = (
      timeZone: string,
      event: Partial<ComebackEvent>,
      days = ['10', '11', '12', '13'],
    ) => {
      const sent = new Set<string>()
      return days.flatMap((day) => {
        const messages = buildComebackNotifications(
          [sub('u1')],
          [follow('u1', 'g1')],
          [ev(event)],
          sent,
          new Date(`2027-01-${day}T11:50:00Z`),
          undefined,
          new Map([['u1', timeZone]]),
        )
        for (const { record } of messages) sent.add(`u1:${record.eventId}:${record.kind}`)
        return messages.map((m) => `${day} ${m.payload.title.split(':')[0]}`)
      })
    }

    it('« C’est sorti » n’arrive jamais avant la sortie', () => {
      // 13 h à Séoul le 12, 20 h la veille à Los Angeles : le robot y passe à 3 h 50.
      const atNoon = { startAt: '2027-01-12T04:00:00Z' }
      expect(received('Asia/Tokyo', atNoon)).toEqual(['11 ⏳ Tomorrow', '12 🔥 Out now'])
      expect(received('America/Los_Angeles', atNoon)).toEqual(['10 ⏳ Tomorrow', '12 🔥 Out now'])
    })

    it('sans heure, c’est le jour de Séoul, partout', () => {
      const someTime = { status: 'tentative', type: 'release', startAt: '2027-01-11T15:00:00Z' }
      for (const zone of ['Asia/Tokyo', 'Europe/Paris', 'America/Los_Angeles']) {
        expect(received(zone, someTime), zone).toEqual(['11 ⏳ Tomorrow', '12 🔥 Out now'])
      }
    })

    it('un clip surprise du soir, trouvé le lendemain, est encore annoncé', () => {
      const atEight = { startAt: '2027-01-11T11:00:00Z' } // 20 h à Séoul, après le relevé
      expect(received('Asia/Tokyo', atEight, ['12', '13'])).toEqual(['12 🔥 Out now'])
    })

    it('« aujourd’hui », si l’annonce arrive tard', () => {
      const messages = buildComebackNotifications(
        [sub('u1')],
        [follow('u1', 'g1')],
        [ev({ startAt: '2026-06-09T09:00:00Z' })],
        new Set(),
        NOW,
      )
      expect(messages.map((m) => [m.payload.title, m.payload.body])).toEqual([
        ['⏳ Today: aespa — Whiplash', 'Dropping today'],
      ])
      expect(messages[0].record.kind).toBe('day_before')
    })

    it('sans map de fuseaux → identique au comportement KST historique', () => {
      const withEmpty = buildComebackNotifications(
        [sub('u1')],
        [follow('u1', 'g1')],
        [ev()],
        new Set(),
        NOW,
        undefined,
        new Map(),
      )
      const without = buildComebackNotifications(
        [sub('u1')],
        [follow('u1', 'g1')],
        [ev()],
        new Set(),
        NOW,
      )
      expect(withEmpty).toEqual(without)
      expect(without[0].record.kind).toBe('day_of')
    })

    it('demain, d’un mois à l’autre, à l’ouest', () => {
      // now = 30/06 20:00 UTC → 30/06 13:00 à LA (jour local 06-30).
      // Event 01/07 19:00 UTC → 01/07 12:00 à LA = demain local → day_before.
      const nowUtc = new Date('2026-06-30T20:00:00Z')
      const messages = buildComebackNotifications(
        [sub('la')],
        [follow('la', 'g1')],
        [ev({ startAt: '2026-07-01T19:00:00Z' })],
        new Set(),
        nowUtc,
        undefined,
        new Map([['la', 'America/Los_Angeles']]),
      )
      expect(messages).toHaveLength(1)
      expect(messages[0].record.kind).toBe('day_before')
    })
  })
})
