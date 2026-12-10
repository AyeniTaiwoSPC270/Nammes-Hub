import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Lobby, QuestionScreen } from './HostQuiz.jsx'

// The host screens are projector-tuned: they were built at 1280 px, where a row of small controls and a 400 px join
// code both look fine. Hosting a pub quiz from a phone is the realistic case, and the failure is not a crash — it is a
// bar that clips the game menu, or a six-digit code that wraps onto a second line and reads as two numbers.
//
// So this renders the real screens and asserts the phone contract in the markup. It cannot measure a viewport, which is
// why the numbers below are the classes that were measured at 390 px and 320 px in Chrome; the test's job is to fail
// when somebody removes them. jsdom and renderToStaticMarkup share the same limitation: neither lays anything out.

vi.mock('../components/quiz/QuizParts.jsx', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, SoundControl: () => null }
})
vi.mock('../components/quiz/QuizThemeToggle.jsx', () => ({ default: () => null, QuizThemeToggle: () => null }))

// Lobby builds its join address (and shows it) from window.location during render, which a server render has not got.
beforeEach(() => {
  vi.stubGlobal('window', { location: { origin: 'https://nammeshub.com.ng', host: 'nammeshub.com.ng' } })
})

const SESSION = {
  id: 's1',
  join_code: '4B7K9M',
  max_players: 40,
  locked: false,
  autopilot: false,
  bracket_mode: false,
  full_at: null,
  scheduled_at: null,
  theme: null,
}

const PLAYERS = [
  { id: 'p1', nickname: 'Ada', total_score: 20, avatar_id: 3, streak: 0, team_id: null },
  { id: 'p2', nickname: 'Euler', total_score: 10, avatar_id: 7, streak: 0, team_id: null },
]

const AUTO = { on: true, toggle: () => {}, secondsLeft: 8 }

function lobby() {
  return renderToStaticMarkup(
    <Lobby
      session={SESSION}
      title="MTH 204"
      players={PLAYERS}
      questionCount={12}
      onStart={() => {}}
      busy={false}
      maxPlayers={40}
      fullLeft={null}
      auto={AUTO}
      locked={false}
      onToggleLock={() => {}}
      onKick={() => {}}
      onRename={() => {}}
      teams={[]}
      onAddBots={() => {}}
      onRemoveBots={() => {}}
      onSetBracket={() => {}}
      autopilot={false}
      startsIn={null}
    />,
  )
}

function question() {
  return renderToStaticMarkup(
    <QuestionScreen
      title="MTH 204"
      index={2}
      total={12}
      busy={false}
      question={{
        id: 'q1',
        type: 'multiple',
        text: 'Which course covers eigenvalues?',
        options: ['MTH 204', 'STA 201', 'CSC 211', 'ENG 101'],
        correct_index: 0,
        image_path: null,
        image_alt: null,
        points_multiplier: 1,
        time_limit_seconds: 30,
      }}
      optionOrder={null}
      remaining={23}
      answered={2}
      playerCount={2}
      onEnd={() => {}}
      paused={false}
      onTogglePause={() => {}}
      onExtend={() => {}}
      canExtend
      onSkip={() => {}}
    />,
  )
}

const classes = (html, tag) => [...html.matchAll(new RegExp(`<${tag}[^>]*class="([^"]*)"`, 'g'))].map((m) => m[1])

describe('the host screens on a phone', () => {
  it('keeps the six-digit join code on one line at 320 px', () => {
    // Six tiles at the projector's w-20 plus gaps is 568 px. The phone tile is w-8 (32 px) and h-14, which is 6*32 +
    // 5 gaps + the separator = 244 px inside the 296 px a 320 px screen leaves after main's padding.
    const tiles = classes(lobby(), 'span').filter((c) => c.includes('qz-pop flex h-14 w-8'))
    expect(tiles).toHaveLength(6)
    expect(tiles[0]).toContain('sm:h-28 sm:w-20')
  })

  it('pins one full-width action to the bottom of the screen, clear of the iPhone home indicator', () => {
    const markup = lobby()
    expect(markup).toContain('safe-area-inset-bottom')
    const actions = classes(markup, 'button').filter((c) => c.includes('min-h-14'))
    expect(actions.some((c) => c.includes('w-full') && c.includes('sm:w-auto'))).toBe(true)
  })

  it('gives every secondary host control a 44 px tap target', () => {
    // Lock lobby, Bracket and Test bots are icon+label pills on a projector; on a phone they were 36 px tall.
    const controls = classes(lobby(), 'button').filter((c) => c.includes('rounded-full border'))
    expect(controls.length).toBeGreaterThan(0)
    for (const control of controls) expect(control).toContain('min-h-11')
  })

  it('stacks answer options one per row below sm and pins End question to the thumb zone', () => {
    const markup = question()
    expect(markup).toContain('grid flex-1 gap-3 sm:grid-cols-2')
    expect(markup).toContain('min-h-[96px]')
    // Four 120 px tiles plus the question and the header do not fit a 568 px-tall phone, which is why they shrink.
    expect(markup).toContain('sm:min-h-[120px]')
  })
})
