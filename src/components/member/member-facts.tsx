import { localDayKey, monthYear } from '@/lib/events/date'
import { INTL_LOCALES } from '@/lib/i18n/config'
import { dateFormat } from '@/lib/i18n/formats'
import { daysToBirthday, zodiacSign } from '@/lib/members/birthday'
import { koreanName } from '@/lib/members/names'
import { ageFromBirthday } from '@/lib/members/queries'
import { useT } from '#i18n'

interface Fact {
  label: string
  value: string
  note?: string
}

/**
 * L'essentiel sur une personne, en cases : seulement ce qu'on sait. L'âge et le
 * décompte suivent le jour du visiteur, comme le calendrier. Pour qui n'est plus là
 * (Jonghyun, Moonbin) : sa date de naissance, sans âge ni décompte.
 */
export function MemberFacts({
  member,
  debutDate,
  fandomName,
  isMaknae = false,
  timeZone,
}: {
  member: {
    real_name: string | null
    other_names: string[] | null
    birthday: string | null
    position: string | null
    status: string
  }
  debutDate?: string | null
  fandomName?: string | null
  isMaknae?: boolean
  timeZone: string
}) {
  const t = useT()
  const facts: Fact[] = []

  const inKorean = koreanName(member.other_names)
  if (inKorean) facts.push({ label: t('In Korean'), value: inKorean })
  if (member.real_name) facts.push({ label: t('Real name'), value: member.real_name })
  if (member.birthday && member.status === 'deceased') {
    const born = dateFormat(INTL_LOCALES[t.locale], {
      timeZone: 'UTC',
      dateStyle: 'long',
    }).format(new Date(member.birthday))
    facts.push({ label: t('Born'), value: born })
  } else if (member.birthday) {
    const today = localDayKey(new Date().toISOString(), timeZone)
    const age = ageFromBirthday(member.birthday, undefined, timeZone)
    if (age !== null)
      facts.push({
        label: t('Age'),
        value: t('{n} yrs', { n: age }),
        note: isMaknae ? t('Maknae of the group') : undefined,
      })
    const days = daysToBirthday(member.birthday, today)
    facts.push({
      label: t('Birthday'),
      value: dateFormat(INTL_LOCALES[t.locale], {
        timeZone: 'UTC',
        day: 'numeric',
        month: 'long',
      }).format(new Date(member.birthday)),
      note: days === 0 ? t('It’s today!') : t.count(days, 'in {n} day', 'in {n} days'),
    })
    facts.push({ label: t('Sign'), value: t(zodiacSign(member.birthday)) })
  }
  // « Soloist » est un repère interne, déjà dit par le titre de la page.
  if (member.position && member.position !== 'Soloist')
    facts.push({ label: t('Position'), value: member.position })
  if (debutDate) facts.push({ label: t('Debut'), value: monthYear(debutDate, t.locale) })
  if (fandomName) facts.push({ label: t('Fandom'), value: fandomName })

  if (facts.length === 0) return null
  return (
    <dl className="bg-border flex flex-wrap gap-px overflow-hidden rounded-xl border">
      {facts.map(({ label, value, note }) => (
        <div key={label} className="bg-card min-w-0 flex-1 basis-[45%] px-4 py-3 sm:basis-[30%]">
          <dt className="text-muted-foreground text-xs">{label}</dt>
          <dd className="mt-0.5 text-sm font-semibold break-words">
            {value}
            {note && (
              <span className="text-muted-foreground block text-xs font-normal">{note}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}
