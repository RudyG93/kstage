# KStage

**The personal k-pop calendar.** Follow your favorite groups and get their releases, music videos,
music shows, concerts and birthdays in one place, in your own timezone.

**Live: [kstage.vercel.app](https://kstage.vercel.app)** · installable on phones · 7 languages · no account needed

## What it does

- **A calendar that is yours.** Pick your groups, the rest disappears. Works without an account.
- **Reminders** the day before and the day of a release, through web push. Also available as an iCal feed.
- **Artist pages** with members, full discography, and a player for each record (Spotify or Apple Music).
- **Music show episodes**: who performed, who won, and the video of each stage.
- **Concerts** by country, with venue and ticket links.

Around 370 artists, 1,700 members and 4,300 music videos, kept up to date by scheduled jobs.

## How it works

```
YouTube · Kpop Wiki · Wikipedia · Apple Music · MusicBrainz · Wikidata · broadcasters
                                   │
                      scheduled jobs (Vercel Cron)
                 parse → match the artist → deduplicate
                                   │
                     PostgreSQL (Supabase, RLS everywhere)
                                   │
                  Next.js server components → the site
```

- **Sources fail, the site doesn't.** Each source has its own module and tests built from real pages. Every run is logged, and daily checks look for what went wrong: dead links, duplicates, missing dates, pages a visitor cannot open.
- **Unknown is shown as unknown.** Many dates are announced without a time. The site never displays an invented hour.
- **Automation first.** An admin page lists only what needs a human decision.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui on Base UI ·
Supabase (PostgreSQL, Auth, Row Level Security) · Vercel · Web Push · Vitest · Playwright

## Run it locally

You need Node 22 and a Supabase project.

```bash
npm install
cp .env.example .env.local   # each variable is explained in the file
npm run dev
```

| Command             | What it does                                    |
| ------------------- | ----------------------------------------------- |
| `npm run dev`       | Development server                              |
| `npm run test`      | Unit and contract tests (Vitest)                |
| `npm run test:e2e`  | End-to-end tests (Playwright). Stop `dev` first |
| `npm run typecheck` | TypeScript                                      |
| `npm run lint`      | ESLint, accessibility rules included            |
| `npm run knip`      | Finds unused files, exports and dependencies    |

## Find your way around

```
src/app/         Pages and API routes
src/components/  Interface, one folder per domain
src/lib/         Logic: data access, scrapers, dates, notifications. Never imports the two above
supabase/        Database migrations
tests/           Contracts (rules the whole code must follow) and end-to-end tests
scripts/         Manual tools
docs/            Written in French. Start with CODE_GUIDE.md
```

The code is in English, most comments and docs are in French.

## Credits

Release and concert data partly from [Kpop Wiki](https://kpop.fandom.com) (CC BY-SA), discographies from
[MusicBrainz](https://musicbrainz.org). KStage is a fan project, not affiliated with any label or artist.
