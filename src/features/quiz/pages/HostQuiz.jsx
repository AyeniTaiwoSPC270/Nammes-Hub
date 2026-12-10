import { useCallback, useEffect, useLayoutEffect, memo, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { supabase } from '../../../lib/supabaseClient'
import { hostAction, hostOp, deleteQuizSession, OPTION_STYLES, secondsRemaining, elapsedAtPauseMs, rankPlayers, formatScore, autoSecondsLeft, preserveSessionTheme, AUTO_ADVANCE_MS, FULL_LOBBY_COUNTDOWN_MS } from '../../../data/quiz'
import { isChoiceType, normaliseText, cleanDiagramTargets } from '../../../../api/_lib/quizGrading.js'
import { shownQuestion, shownAnswer, shownSlots, shownOptions } from '../../../../api/_lib/quizDraw.js'
import { DiagramTap } from '../components/DiagramTap'
import { rankTeams, teamStyle } from '../../../data/quizTeams'
import MathText from '../components/MathText'
import { useCountUp } from '../../../lib/useCountUp'
import { useProjectorFit } from '../../../lib/projectorFit'
import { AnswerShape, Avatar, CountdownRing, Confetti, QuizBackdrop, QuizTopBar, SoundControl, SponsorStrip } from '../components/QuizParts'
import { quizSound, tickSound, stateSound, revealSting, applauseSound, leaderboardChimes, revealHoldMs, effectOn, DRUMROLL_START_MS } from '../lib/quizSound'
import { sanitizeTheme } from '../../../../api/_lib/quizTheme.js'
import { quizAudio } from '../lib/quizAudioStore'
import { QuizThemeScope, useQuizTheme } from '../components/QuizTheme'
import { CharacterCastContext } from '../components/characterCastContext.js'
import { BracketBoard, BracketPodium, BracketPanel } from '../components/BracketParts'
import { isRoundEnd, roundOfQuestion } from '../../../../api/_lib/quizBracketMath.js'
import BotPanel from '../components/BotPanel'
import { HostMenu, HostMenuProvider } from '../components/HostMenu'
import ResultCardModal from '../components/ResultCardModal'
import { boardCardUrl, cardFilename } from '../lib/quizCard'

// Projector screen for a live quiz. The host's browser only ever asks the server to move the game on
// (/api/quiz?action=advance); everything else here is reading. Spec: docs/superpowers/specs/2026-09-30-live-quiz-design.md

const POLL_MS = 2500

function Stage({ title, chip, footer, children }) {
  // Projector screens should not need scrolling, so they shrink to fit the window.
  const mainRef = useRef(null)
  useProjectorFit(mainRef, { baseMaxWidth: 1400 })
  return (
    <div className="relative isolate flex min-h-screen flex-col bg-paper text-ink-900">
      <QuizBackdrop surface="projector" />
      <QuizTopBar title={title} hideThemeOnPhone>
        {chip}
        <SoundControl />
        <HostMenu />
      </QuizTopBar>
      <main ref={mainRef} className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-4 px-3 py-4 sm:gap-6 sm:px-8 sm:py-6">{children}</main>
      {/* The footer is the host's thumb bar on a phone: it stays stuck to the bottom of the screen, stacks its action
          above the secondary controls, and leaves room for an iPhone's home indicator. On a laptop it is the same
          single row it has always been. */}
      {footer && (
        <footer className="sticky bottom-0 z-20 border-t border-hairline bg-paper/90 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:px-8 sm:py-4">
          <div className="mx-auto flex w-full max-w-[1400px] flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">{footer}</div>
        </footer>
      )}
    </div>
  )
}

function Chip({ children, tone = 'plain' }) {
  return (
    <span
      className={[
        'inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold sm:px-4 sm:py-2 sm:text-sm',
        tone === 'accent' ? 'bg-orange-500 text-white' : 'border border-hairline bg-surface text-ink-900',
      ].join(' ')}
    >
      {children}
    </span>
  )
}

function ActionButton({ children, onClick, disabled, tone = 'accent', icon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={[
        // w-full below sm and the min height are the phone contract: a host at a lectern gets one wide, 56 px-tall target
        // per screen instead of a row of small ones to hunt for.
        'inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-lg font-bold shadow-md transition-transform sm:min-h-0 sm:w-auto sm:px-8 sm:py-4 sm:text-xl',
        tone === 'accent' ? 'bg-orange-500 text-white hover:bg-orange-600' : 'border border-hairline bg-surface text-ink-900 hover:bg-surface-low',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer active:scale-[0.98]',
      ].join(' ')}
    >
      {icon && <span className="material-symbols-outlined" aria-hidden="true">{icon}</span>}
      {children}
    </button>
  )
}

// Reveal and leaderboard move on by themselves; the host can pause that, or just click ahead.
function AutoAdvance({ auto, noun = 'auto-advance' }) {
  return (
    <button
      type="button"
      onClick={auto.toggle}
      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-hairline bg-surface px-4 py-2 text-sm font-bold text-ink-900 hover:bg-surface-low"
    >
      <span className="material-symbols-outlined" aria-hidden="true">{auto.on ? 'pause' : 'play_arrow'}</span>
      {auto.on ? `Pause ${noun}` : `Resume ${noun}`}
    </button>
  )
}

function withCountdown(label, auto) {
  return auto.on ? `${label} (${auto.secondsLeft}s)` : label
}

// The question as the audience reads it: optional picture, then the text (with maths if it has any).
function QuestionHeading({ question, size = 'large' }) {
  const big = size === 'large'
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-4">
      {question.multiplier === 2 && (
        <span className="qz-pop rounded-full bg-orange-500 px-5 py-1.5 text-lg font-bold uppercase tracking-[0.12em] text-white shadow-md">Double points</span>
      )}
      {question.imageUrl && (
        <img
          src={question.imageUrl}
          alt={question.imageAlt}
          className={`w-auto max-w-full rounded-2xl bg-white object-contain shadow-md ring-1 ring-black/10 ${big ? 'max-h-[34vh]' : 'max-h-[26vh]'}`}
        />
      )}
      <h1 className={`qz-rise px-2 text-center font-bold leading-tight ${big ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-4xl'}`}>
        <MathText>{question.text}</MathText>
      </h1>
    </div>
  )
}

// Small round icon button used by the host controls.
function ControlButton({ icon, label, onClick, disabled, active }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      className={[
        // min-h-11 keeps every host control a 44 px tap target on a phone, which is the size a finger actually hits.
        'inline-flex min-h-11 items-center gap-2 rounded-full border px-3 py-2 text-sm font-bold sm:px-4',
        active ? 'border-orange-500 bg-orange-500 text-white' : 'border-hairline bg-surface text-ink-900 hover:bg-surface-low',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
      ].join(' ')}
    >
      <span className="material-symbols-outlined" aria-hidden="true">{icon}</span>
      {label}
    </button>
  )
}

// Where the manage-a-player panel goes, given the button's box and the panel's own size.
//
// Extracted so it can be tested without a browser. Which side has room depends on where the player row wrapped, so
// there is no single answer CSS could have given us, and the previous attempt -- anchoring right -- sent the panel off the
// left of the screen for a player near the start of a row. Every position below is clamped to the viewport, so a panel
// cannot hang off any edge no matter where the button is.
export function placePlayerMenu({ anchor, panel, viewport, gap = 8 }) {
  const fitsRight = anchor.left + panel.width + gap <= viewport.width - gap
  const left = fitsRight ? anchor.left + gap : Math.max(gap, anchor.right - panel.width - gap)
  const below = anchor.bottom + gap
  const top = below + panel.height + gap <= viewport.height ? below : Math.max(gap, anchor.top - panel.height - gap)
  return { left, top, opensRight: fitsRight, opensUp: below + panel.height + gap > viewport.height }
}

// The manage-a-player menu, placed by measuring the button rather than by anchoring to it.
//
// It used to be an absolutely-positioned panel inside the player's pill, which cannot work: the pill is inline-flex and
// shrink-to-fit, so the panel inherited the pill's width and wrapped its three items into an unreadable column. Anchoring
// it right instead moved the failure -- a player near the left edge then pushed a 16rem panel off the side of the screen.
//
// So it is measured: rendered into a portal on the body (which also escapes the `zoom` useProjectorFit puts on <main>,
// where a fixed child would be scaled and misplaced) and clamped to the viewport. Every edge case is then the same case.
function PlayerMenu({ anchor, player, onRename, onKick, onClose }) {
  const ref = useRef(null)
  const [place, setPlace] = useState(null)

  useLayoutEffect(() => {
    if (!anchor || typeof window === 'undefined') return undefined
    const position = () => {
      const rect = anchor.getBoundingClientRect()
      const panel = ref.current
      setPlace(
        placePlayerMenu({
          anchor: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
          panel: {
            width: panel?.offsetWidth || MENU_WIDTH_PX,
            height: panel?.offsetHeight || MENU_HEIGHT_PX,
          },
          viewport: { width: window.innerWidth, height: window.innerHeight },
        }),
      )
    }
    position()
    // The projector screen re-renders several times a second, and this menu must not drift with the countdown.
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [anchor])

  // Escape closes it, and so does a click anywhere outside both the button and the panel. Without this the only way out
  // was to hit the pencil again, which on a projector mid-game is a hunt.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    const onDown = (e) => {
      if (ref.current?.contains(e.target) || anchor?.contains(e.target)) return
      onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [anchor, onClose])

  const items = [
    { label: 'Rename to "Player ###"', run: () => onRename(player) },
    { label: 'Remove from game', run: () => onKick(player, false) },
    { label: 'Remove and block this name', run: () => onKick(player, true), danger: true },
  ]

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={`Manage ${player.nickname}`}
      // Invisible until measured: painting at 0,0 first is the flash of a panel in the top-left corner.
      style={{ position: 'fixed', left: place?.left ?? -9999, top: place?.top ?? -9999, width: MENU_WIDTH_PX, zIndex: 60 }}
      className="flex flex-col rounded-2xl border border-hairline bg-surface p-2 text-base shadow-xl"
    >
      {items.map((item) => (
        <button
          key={item.label}
          role="menuitem"
          type="button"
          onClick={() => {
            onClose()
            item.run()
          }}
          className={`min-h-12 cursor-pointer whitespace-nowrap rounded-xl px-3 py-2 text-left hover:bg-surface-low ${item.danger ? 'text-red-600' : ''}`}
        >
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  )
}

// The panel's real width, needed to place it before it has painted. Matches Tailwind's w-64.
const MENU_WIDTH_PX = 256
// Only a fallback for the first measurement; the panel reports its own height as soon as it has rendered.
const MENU_HEIGHT_PX = 168

// The five screens are exported so hostMobileLayout.test.jsx can render each one with phone-sized props, no live game
// and no projector. A source scan cannot see a class that overflows a 320 px column; rendering the markup can.
export function Lobby({ session, title, players, questionCount, onStart, busy, maxPlayers, fullLeft, auto, locked, onToggleLock, onKick, onRename, teams, onAddBots, onRemoveBots, onSetBracket, autopilot, startsIn }) {
  const [menuFor, setMenuFor] = useState(null)
  // One map of pencil buttons rather than a `useRef` per row: a hook cannot be called from inside the player list,
  // because the list grows and shrinks as people join and React requires the hook order to be identical every render.
  // The menu measures this button to decide which side of it has room.
  const menuAnchors = useRef(new Map())
  const [botsOpen, setBotsOpen] = useState(false)
  const [bracketOpen, setBracketOpen] = useState(false)
  const botCount = players.filter((p) => p.bot_skill).length
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams])
  // In a team game players are listed team by team, each with a coloured tag.
  const orderedPlayers = useMemo(
    () => (teams.length ? [...players].sort((a, b) => (teamById.get(a.team_id)?.position ?? 99) - (teamById.get(b.team_id)?.position ?? 99)) : players),
    [players, teams, teamById],
  )
  const [qr, setQr] = useState('')
  const joinUrl = `${window.location.origin}/play?code=${session.join_code}`
  const digits = session.join_code.split('')
  const theme = useQuizTheme()
  const isFull = fullLeft !== null
  const fillPercent = Math.min(100, Math.round((players.length / maxPlayers) * 100))

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(joinUrl, { width: 360, margin: 1 }).then((url) => {
      if (!cancelled) setQr(url)
    })
    return () => {
      cancelled = true
    }
  }, [joinUrl])

  return (
    <Stage
      title={title}
      chip={<Chip>{questionCount} question{questionCount === 1 ? '' : 's'}</Chip>}
      footer={
        <>
          <div className="flex flex-wrap items-center gap-3">
            <ControlButton icon={locked ? 'lock' : 'lock_open'} label={locked ? 'Unlock lobby' : 'Lock lobby'} onClick={onToggleLock} active={locked} />
            {!teams.length && <ControlButton icon="account_tree" label={session.bracket_mode ? 'Bracket on' : 'Bracket'} onClick={() => setBracketOpen((v) => !v)} active={bracketOpen || session.bracket_mode} />}
            <ControlButton icon="smart_toy" label={botCount > 0 ? `Test bots (${botCount})` : 'Test bots'} onClick={() => setBotsOpen((v) => !v)} active={botsOpen} />
            {autopilot ? (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {/* The clock an open quiz runs on, shown here because this is the screen the admin is looking at when
                    they wonder whether it is about to start. Before anyone joins there is no clock yet, so it says
                    when the room was set for rather than inventing a countdown. */}
                <span className="inline-flex items-center gap-1 font-semibold text-ink-900">
                  <span className="material-symbols-outlined text-base" aria-hidden="true">hourglass_top</span>
                  {startsIn == null
                    ? session.scheduled_at
                      ? `Set for ${new Date(session.scheduled_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
                      : 'Waiting for the first player'
                    : startsIn > 0
                      ? `Starts in ${Math.ceil(startsIn / 1000)}s`
                      : 'Starting…'}
                </span>
                <span className="text-ink-muted">Runs automatically. You can close this screen; the game carries on.</span>
              </span>
            ) : isFull ? (
              <AutoAdvance auto={auto} noun="auto-start" />
            ) : (
              <span className="text-ink-muted">
                {locked ? 'The lobby is locked: nobody new can join.' : players.length === 0 ? 'Players will appear here as they join.' : 'Everyone in? Start when you are ready.'}
              </span>
            )}
          </div>
          <ActionButton onClick={onStart} disabled={busy || players.length === 0} icon="play_arrow">
            {players.length === 0
              ? 'Waiting for players…'
              : isFull
                ? withCountdown('Start now', { on: auto.on, secondsLeft: fullLeft })
                : `Start game (${players.length})`}
          </ActionButton>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="qz-rise flex flex-col justify-between gap-6 rounded-3xl qz-deep p-5 text-white shadow-xl sm:gap-8 sm:p-10">
          <div>
            {theme.headline && <h2 className="mb-4 text-3xl font-bold leading-tight text-white sm:text-5xl">{theme.headline}</h2>}
            <p className="text-lg font-semibold uppercase tracking-[0.14em] text-orange-100/80">Join the game</p>
            <p className="mt-1 text-2xl font-semibold sm:text-3xl">
              Go to <span className="text-orange-100">{window.location.host}/play</span> and enter
            </p>
            {theme.tagline && <p className="mt-3 text-xl text-white/80">{theme.tagline}</p>}
            {/* Shown on the projector, so the host can put a struggling phone on the light client without asking a
                student to type a second address. The toggle on /play cannot help a first load -- 263 KB of backdrop
                has arrived by then -- which is the whole reason the second client exists. */}
            <p className="mt-4 text-sm text-orange-100/70">
              Slow connection? <span className="text-orange-100">{window.location.host}/play/low</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-3" aria-label={`Game code ${digits.join(' ')}`}>
            {digits.map((d, i) => (
              <span key={i} className="contents">
                {i === 3 && <span className="mx-0.5 text-2xl font-bold text-white/40 sm:mx-1 sm:text-4xl" aria-hidden="true">·</span>}
                {/* A phone is 320 px at its narrowest, and six 56 px tiles plus gaps is 400: the code wrapped onto a
                    second line and read as two numbers. These sizes keep all six on one row down to 320 px. */}
                <span
                  className="qz-pop flex h-14 w-8 items-center justify-center rounded-xl bg-white/12 text-2xl font-bold shadow-inner ring-1 ring-white/20 sm:h-28 sm:w-20 sm:rounded-2xl sm:text-7xl"
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  {d}
                </span>
              </span>
            ))}
          </div>
          <ol className="grid gap-3 text-base text-white/85 sm:grid-cols-3">
            {['Open the link or scan the QR', 'Type the game code', 'Pick a nickname and join'].map((step, i) => (
              <li key={step} className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-500 font-bold">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </section>

        <section className="qz-rise flex flex-col items-center justify-center gap-4 rounded-3xl border border-hairline bg-surface p-5 text-center shadow-md sm:p-6">
          {qr ? (
            <img src={qr} alt={`QR code to join game ${session.join_code}`} className="h-48 w-48 rounded-2xl bg-white p-3 shadow-sm sm:h-72 sm:w-72" />
          ) : (
            <div className="h-48 w-48 animate-pulse rounded-2xl bg-surface-low sm:h-72 sm:w-72" />
          )}
          <p className="text-xl font-bold">Scan to join</p>
          <p className="text-sm text-ink-muted">The code is filled in for you.</p>
        </section>
      </div>
      <SponsorStrip placement="lobby" />
      {bracketOpen && !teams.length && <BracketPanel session={session} playerCount={players.length} questionCount={questionCount} busy={busy} onChange={onSetBracket} />}
      {botsOpen && <BotPanel botCount={botCount} spotsLeft={Math.max(0, maxPlayers - players.length)} busy={busy} onAdd={onAddBots} onRemove={onRemoveBots} />}

      <section className="rounded-3xl border border-hairline bg-surface p-4 shadow-md sm:p-8">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-bold">Players</h2>
          <span className="flex h-9 min-w-9 items-center justify-center rounded-full bg-orange-500 px-3 text-lg font-bold text-white">
            {players.length} / {maxPlayers}
          </span>
          <div className="ml-2 hidden h-3 flex-1 overflow-hidden rounded-full bg-hairline/60 sm:block" aria-hidden="true">
            <div className="h-full rounded-full bg-orange-500 transition-[width] duration-500" style={{ width: `${fillPercent}%` }} />
          </div>
        </div>
        {isFull && (
          <div role="status" className="qz-pop mt-4 flex items-center gap-4 rounded-2xl bg-orange-500 p-4 text-white shadow-md">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/20 text-3xl font-bold">{auto.on ? fullLeft : '⏸'}</span>
            <div>
              <p className="text-xl font-bold">Lobby full!</p>
              <p className="text-white/90">
                {auto.on ? `The game starts in ${fullLeft} second${fullLeft === 1 ? '' : 's'}, or press Start now.` : 'Auto-start is paused. Press Start now when you are ready.'}
              </p>
            </div>
          </div>
        )}
        {teams.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Teams">
            {teams.map((t) => (
              <li key={t.id} className={`rounded-full px-3 py-1 text-sm font-bold ${teamStyle(t.color).soft} ${teamStyle(t.color).text}`}>
                {t.name} · {players.filter((p) => p.team_id === t.id).length}
              </li>
            ))}
          </ul>
        )}
        {players.length === 0 ? (
          <p className="mt-6 flex items-center gap-3 text-lg text-ink-muted">
            <span className="qz-float inline-block text-3xl" aria-hidden="true">π</span>
            Waiting for the first player to join…
          </p>
        ) : (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Players">
            {orderedPlayers.map((p) => (
              <li key={p.id} className="qz-pop">
                <span className="inline-flex items-center gap-2 rounded-full border border-hairline bg-paper py-1 pl-1.5 pr-2 text-base font-semibold sm:text-lg">
                  <Avatar name={p.nickname} avatarId={p.avatar_id} mood={players.length > 16 ? 'static' : 'idle'} className="h-10 w-10 sm:h-12 sm:w-12" />
                  <span className="max-w-28 truncate sm:max-w-40">{p.nickname}</span>
                  {teamById.get(p.team_id) && (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold text-white ${teamStyle(teamById.get(p.team_id).color).bg}`}>{teamById.get(p.team_id).name}</span>
                  )}
                  <button
                    ref={(el) => {
                      // Null on unmount (and briefly on every re-render, because this callback is not stable), so the
                      // map is kept in step rather than left holding a detached node that would measure as 0x0.
                      if (el) menuAnchors.current.set(p.id, el)
                      else menuAnchors.current.delete(p.id)
                    }}
                    type="button"
                    onClick={() => setMenuFor(menuFor === p.id ? null : p.id)}
                    aria-label={`Manage ${p.nickname}`}
                    aria-expanded={menuFor === p.id}
                    className="ml-1 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-surface-low hover:text-ink-900"
                  >
                    <span className="material-symbols-outlined text-2xl" aria-hidden="true">edit</span>
                  </button>
                </span>
                {menuFor === p.id && (
                  <PlayerMenu
                    anchor={menuAnchors.current.get(p.id)}
                    player={p}
                    onRename={onRename}
                    onKick={onKick}
                    onClose={() => setMenuFor(null)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Stage>
  )
}

// What the audience needs to know about a question row (the host reads the full row, including the answer).
function toView(question, optionOrder = null) {
  return {
    text: question.text,
    imageUrl: question.image_path ? supabase.storage.from('quiz-images').getPublicUrl(question.image_path).data.publicUrl : null,
    imageAlt: question.image_alt ?? '',
    multiplier: question.points_multiplier ?? 1,
    // The projector renders a diagram question as its picture, not as a list of options, and an ordering question as
    // its steps in the order they were DRAWN - not the order they were authored, which is the answer.
    type: question.type ?? 'multiple',
    options: shownOptions(question, optionOrder),
  }
}

function AnswerTiles({ question, children }) {
  return (
    <div className="grid flex-1 gap-3 sm:grid-cols-2 sm:gap-4">
      {question.options.map((option, i) => children(option, i))}
    </div>
  )
}

// Skipping throws the question away, so it asks twice.
function SkipButton({ onSkip, disabled }) {
  const [sure, setSure] = useState(false)
  useEffect(() => {
    if (!sure) return undefined
    const timer = setTimeout(() => setSure(false), 3000)
    return () => clearTimeout(timer)
  }, [sure])
  return (
    <ControlButton
      icon="skip_next"
      label={sure ? 'Sure? Skip it' : 'Skip'}
      active={sure}
      disabled={disabled}
      onClick={() => {
        if (sure) {
          setSure(false)
          onSkip()
        } else setSure(true)
      }}
    />
  )
}

export function QuestionScreen({ title, question, optionOrder, index, total, remaining, answered, playerCount, onEnd, busy, paused, onTogglePause, onExtend, canExtend, onSkip }) {
  const share = playerCount > 0 ? Math.round((answered / playerCount) * 100) : 0
  const type = question.type ?? 'multiple'
  return (
    <Stage
      title={title}
      chip={<Chip tone="accent">Question {index + 1} of {total}</Chip>}
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2">
            <ControlButton icon={paused ? 'play_arrow' : 'pause'} label={paused ? 'Resume' : 'Pause'} onClick={onTogglePause} active={paused} disabled={busy} />
            <ControlButton icon="more_time" label="+10 s" onClick={onExtend} disabled={busy || !canExtend} />
            <SkipButton onSkip={onSkip} disabled={busy} />
            <span className="hidden text-ink-muted xl:inline">Space ends the question · P pauses · + adds time</span>
          </div>
          <ActionButton onClick={onEnd} disabled={busy} tone="muted" icon="fast_forward">End question</ActionButton>
        </>
      }
    >
      <div className="flex items-center gap-3 rounded-3xl border border-hairline bg-surface p-4 shadow-md sm:gap-6 sm:p-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold sm:text-lg">
            <span className="flex items-center gap-2">
              <span className="material-symbols-outlined text-base text-orange-500 sm:text-xl" aria-hidden="true">groups</span>
              {answered} of {playerCount} answered
            </span>
            <span className="text-ink-muted">{share}%</span>
          </div>
          <div className="mt-3 h-4 overflow-hidden rounded-full bg-hairline/60">
            <div className="h-full rounded-full bg-orange-500 transition-[width] duration-500" style={{ width: `${share}%` }} />
          </div>
        </div>
        <CountdownRing seconds={remaining} total={question.time_limit_seconds} size={104} />
      </div>

      {paused && (
        <div role="status" className="qz-pop mx-auto flex items-center gap-3 rounded-2xl bg-orange-500 px-4 py-2 text-base font-bold text-white shadow-md sm:px-6 sm:py-3 sm:text-xl">
          <span className="material-symbols-outlined" aria-hidden="true">pause</span>
          Paused. The clock is stopped.
        </div>
      )}

      <QuestionHeading question={toView(question, optionOrder)} />

      {isChoiceType(type) ? (
        <AnswerTiles question={question}>
          {(option, i) => (
            <div
              key={i}
              className={`qz-rise flex min-h-[96px] items-center gap-3 rounded-2xl p-4 text-white shadow-lg sm:min-h-[120px] sm:gap-5 sm:rounded-3xl sm:p-6 ${OPTION_STYLES[i].bg}`}
              style={{ animationDelay: `${120 + i * 80}ms` }}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/20 sm:h-16 sm:w-16 sm:rounded-2xl">
                <AnswerShape index={i} className="h-6 w-6 sm:h-9 sm:w-9" />
              </span>
              <span className="text-xl font-bold leading-snug sm:text-4xl"><MathText>{option}</MathText></span>
            </div>
          )}
        </AnswerTiles>
      ) : type === 'diagram' ? (
        // The picture and nothing else. The regions are the answer, so the projector does not draw them here - it
        // draws them on the reveal. A diagram answer is a position on this exact picture, so marking it early would be
        // marking the answer in front of everyone in the room.
        <div className="mx-auto w-full max-w-4xl">
          <DiagramTap src={toView(question).imageUrl} alt={toView(question).imageAlt} disabled />
          <p className="mt-3 text-center text-lg font-bold text-ink-muted sm:text-2xl">Tap the correct region on your phone</p>
        </div>
      ) : type === 'order' ? (
        // Shuffled on the projector too, for the same reason as every other question: the steps are handed to the
        // phones in the order they were drawn, and the projector has to show that same order or "the third one" means
        // something different in the hall than on a handset.
        <ol className="mx-auto flex w-full max-w-4xl flex-col gap-4">
          {toView(question, optionOrder).options.map((option, i) => (
            <li
              key={i}
              className="qz-rise flex min-h-[72px] items-center gap-3 rounded-2xl bg-orange-500 p-4 text-white shadow-lg sm:min-h-[90px] sm:gap-5 sm:rounded-3xl sm:p-6"
              style={{ animationDelay: `${120 + i * 80}ms` }}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/20 text-xl font-bold sm:h-14 sm:w-14 sm:rounded-2xl sm:text-3xl">
                {i + 1}
              </span>
              <span className="text-xl font-bold leading-snug sm:text-4xl"><MathText>{option}</MathText></span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="qz-rise mx-auto flex w-full max-w-3xl items-center gap-4 rounded-3xl border-2 border-dashed border-orange-500 bg-surface p-5 shadow-md sm:gap-5 sm:p-8">
          <span className="material-symbols-outlined text-4xl text-orange-500 sm:text-6xl" aria-hidden="true">text_fields</span>
          <div>
            <p className="text-xl font-bold sm:text-3xl">Type your answer on your phone</p>
            <p className="mt-1 text-base text-ink-muted sm:text-xl">{type === 'numeric' ? 'Numbers only. No units.' : 'Spelling counts, capital letters do not.'}</p>
          </div>
        </div>
      )}
    </Stage>
  )
}

// The typed answers people gave, grouped the way the server matches them, most common first.
function typedGroups(answers) {
  const groups = new Map()
  for (const a of answers) {
    if (!a.answer_text) continue
    const key = normaliseText(a.answer_text) || a.answer_text.trim()
    const entry = groups.get(key) ?? { text: a.answer_text.trim(), count: 0, correct: false }
    entry.count += 1
    if (a.correct === true) entry.correct = true
    groups.set(key, entry)
  }
  return [...groups.values()].sort((x, y) => y.count - x.count).slice(0, 6)
}

// Exported so hostRevealExplanation.test.jsx can render it for real. A source scan cannot catch a ReferenceError: the
// first version of that test asserted the exact wrong identifier was present and passed on a screen that crashed the
// whole projector.
export function RevealScreen({ title, question, index, total, counts, answers, playersById, questionStartedAt, playerCount, onNext, busy, isLast, auto, holdMs = 0, explanation }) {
  const type = question.type ?? 'multiple'
  const choice = isChoiceType(type)
  const isPoll = type === 'poll'
  const scored = !isPoll
  // When a drum roll is playing, the right answer is held back until the roll lands on it, so the reveal is a
  // moment instead of something that was already on screen. Polls never roll and never wait, and with sound effects
  // switched off there is no roll to wait for, so the answer appears exactly as it always did.
  //
  // Whether to hold is decided once, here, and never revisited. The hold depends on whether audio is unlocked and
  // unmuted, either of which can change while this screen is up; reacting to that would take an answer that is
  // already on screen away again and put it back a moment later.
  const holdRef = useRef(holdMs)
  const [unheld, setUnheld] = useState(holdMs <= 0)
  useEffect(() => {
    if (holdRef.current <= 0) return undefined
    const timer = setTimeout(() => setUnheld(true), holdRef.current)
    return () => clearTimeout(timer)
  }, [])
  const revealed = isPoll || unheld
  const max = Math.max(1, ...counts)
  const rightCount = answers.filter((a) => a.correct === true).length
  const percentCorrect = answers.length > 0 ? Math.round((rightCount / answers.length) * 100) : 0
  const startMs = new Date(questionStartedAt).getTime()
  const fastest = answers
    .filter((a) => a.correct === true)
    .map((a) => ({ ...a, ms: new Date(a.answered_at).getTime() - startMs }))
    .filter((a) => Number.isFinite(a.ms))
    .sort((a, b) => a.ms - b.ms)[0]
  const fastestName = fastest ? playersById.get(fastest.player_id)?.nickname : null
  const topVote = Math.max(...counts, 0)
  const groups = useMemo(() => (choice ? [] : typedGroups(answers)), [choice, answers])
  const shownAnswer = type === 'numeric' ? String(Number(question.numeric_answer)) : (question.accepted_answers ?? [])[0]

  const stats = scored
    ? [
        { icon: 'target', label: 'Got it right', value: `${percentCorrect}%`, secret: true },
        { icon: 'bolt', label: 'Fastest correct', value: fastestName ? `${fastestName} · ${(fastest.ms / 1000).toFixed(1)}s` : '—' },
        { icon: 'groups', label: 'Answered', value: `${answers.length} of ${playerCount}` },
      ]
    : [
        { icon: 'groups', label: 'Voted', value: `${answers.length} of ${playerCount}` },
        { icon: 'how_to_vote', label: 'Most popular', value: topVote > 0 ? question.options[counts.indexOf(topVote)] : '—' },
      ]

  return (
    <Stage
      title={title}
      chip={
        <Chip>
          {/* A phone's top bar has the counter, sound, the menu and nothing else to spare; the projector has room. */}
          <span className="sm:hidden">Q{index + 1}/{total}</span>
          <span className="hidden sm:inline">Question {index + 1} of {total} · {scored ? "Time's up" : 'Poll results'}</span>
        </Chip>
      }
      footer={
        <>
          <AutoAdvance auto={auto} />
          <ActionButton onClick={onNext} disabled={busy} icon="arrow_forward">{withCountdown(isLast ? 'Final standings' : 'Leaderboard', auto)}</ActionButton>
        </>
      }
    >
      <QuestionHeading question={toView(question)} size="small" />

      {choice ? (
        <AnswerTiles question={question}>
          {(option, i) => {
            const correct = revealed && i === question.correct_index
            const popular = !revealed ? false : !scored && counts[i] === topVote && topVote > 0
            return (
              <div
                key={i}
                className={[
                  'flex flex-col justify-between gap-3 rounded-2xl p-4 text-white shadow-lg transition-all sm:gap-4 sm:rounded-3xl sm:p-6',
                  OPTION_STYLES[i].bg,
                  correct || popular ? 'qz-pop scale-[1.02] ring-8 ring-ink-900' : scored && revealed ? 'opacity-40' : '',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-3 sm:gap-4">
                  <span className="flex items-center gap-2 text-xl font-bold sm:gap-4 sm:text-3xl">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/20 sm:h-14 sm:w-14 sm:rounded-2xl">
                      {correct ? <span className="material-symbols-outlined text-3xl sm:text-4xl" aria-hidden="true">check</span> : <AnswerShape index={i} className="h-6 w-6 sm:h-8 sm:w-8" />}
                    </span>
                    <MathText>{option}</MathText>
                  </span>
                  <span className="rounded-full bg-black/25 px-3 py-1 text-lg font-bold sm:px-4 sm:text-2xl">{revealed ? counts[i] ?? 0 : '?'}</span>
                </div>
                {/* The counts and the bars are the answer on a lopsided question, so they are held back with
                    everything else and grow on the beat of the drum roll instead. */}
                <div className="h-3 overflow-hidden rounded-full bg-black/25">
                  <div
                    className="h-full rounded-full bg-white transition-[width] duration-700"
                    style={{ width: revealed ? `${((counts[i] ?? 0) / max) * 100}%` : '0%' }}
                  />
                </div>
              </div>
            )
          }}
        </AnswerTiles>
      ) : type === 'diagram' ? (
        // Now the regions are drawn, because the answer is public. Same picture, same mapping, so what the room is shown
        // is exactly what a tap was graded against.
        <div className="mx-auto w-full max-w-4xl">
          <DiagramTap
            src={toView(question).imageUrl}
            alt={toView(question).imageAlt}
            targets={cleanDiagramTargets(question.diagram_targets)}
            marked={revealed}
            disabled
          />
          {revealed && <p className="mt-3 text-center text-2xl font-bold text-ink-muted">The regions a tap was graded against</p>}
        </div>
      ) : type === 'order' ? (
        // The authored order IS the answer, so the reveal walks the steps in the order they had to be put in - the
        // opposite of the open question, which shows them in the order they were drawn.
        <ol className="mx-auto flex w-full max-w-4xl flex-col gap-3">
          {(question.options ?? []).map((step, i) => (
            <li
              key={i}
              className={`qz-rise flex min-h-14 items-center gap-3 rounded-2xl p-4 shadow-lg sm:min-h-16 sm:gap-5 sm:rounded-3xl sm:p-5 ${revealed ? 'bg-green-700 text-white' : 'bg-surface text-ink-900'}`}
              style={{ animationDelay: `${120 + i * 80}ms` }}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/20 text-xl font-bold sm:h-12 sm:w-12 sm:rounded-2xl sm:text-2xl">{i + 1}</span>
              <span className="text-lg font-bold leading-snug sm:text-3xl"><MathText>{step}</MathText></span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-2">
          {revealed ? (
            <div className="qz-pop flex flex-col justify-center gap-2 rounded-3xl bg-green-700 p-5 text-white shadow-lg sm:p-8">
              <p className="flex items-center gap-2 text-lg font-bold uppercase tracking-[0.12em] text-white/80">
                <span className="material-symbols-outlined" aria-hidden="true">check</span>
                Correct answer
              </p>
              <p className="break-words text-4xl font-bold sm:text-6xl">{shownAnswer}</p>
              {type === 'numeric' && Number(question.numeric_tolerance) > 0 && <p className="text-lg text-white/80">Anything within ±{Number(question.numeric_tolerance)} counted.</p>}
            {type === 'text' && (question.accepted_answers ?? []).length > 1 && (
              <p className="text-lg text-white/80">Also accepted: {(question.accepted_answers ?? []).slice(1).join(', ')}</p>
            )}
            </div>
          ) : null}

          <div className="rounded-3xl border border-hairline bg-surface p-4 shadow-md sm:p-6">
            <p className="mb-3 text-sm font-bold uppercase tracking-[0.1em] text-ink-muted">What people typed</p>
            {groups.length === 0 ? (
              <p className="text-lg text-ink-muted">Nobody answered.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {groups.map((g) => (
                  <li key={g.text} className={`flex items-center gap-3 rounded-xl px-4 py-2 text-xl font-semibold ${g.correct && revealed ? 'bg-green-600/15 text-green-600' : 'bg-surface-low'}`}>
                    <span className="material-symbols-outlined" aria-hidden="true">{g.correct && revealed ? 'check_circle' : 'close'}</span>
                    <span className="min-w-0 flex-1 truncate">{g.text}</span>
                    <span className="tabular-nums">{g.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* The explanation goes on the wall as well as the phones, and it is held back with the answer rather than shown
          early: it explains the right answer, so putting it on screen while the drum roll is still spinning would give
          the room the reasoning before it has the question's verdict. */}
      {explanation && (
        <div className="mx-auto w-full max-w-4xl rounded-3xl border border-hairline bg-surface p-4 shadow-md sm:p-6">
          <p className="mb-2 text-sm font-bold uppercase tracking-[0.1em] text-ink-muted">Why</p>
          <p className={`break-words text-lg leading-snug text-ink-900 sm:text-2xl ${revealed ? '' : 'opacity-40'}`}>
            <MathText>{explanation}</MathText>
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="flex items-center gap-4 rounded-2xl border border-hairline bg-surface p-4 shadow-sm">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-500">
              <span className="material-symbols-outlined" aria-hidden="true">{stat.icon}</span>
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-[0.1em] text-ink-muted">{stat.label}</div>
              <div className="truncate text-xl font-bold">{stat.secret && !revealed ? '…' : stat.value}</div>
            </div>
          </div>
        ))}
      </div>
    </Stage>
  )
}

const MEDALS = ['🥇', '🥈', '🥉']

// The leaderboard replays the round: rows start in last round's order with last round's scores, the scores count up,
// then the rows slide into their new places. Risers spring up and their characters jump; fallers sink and look sad.
const ROW_H = 88
const ROW_GAP = 12
const PITCH = ROW_H + ROW_GAP
const SHOWN = 5
// Rows sliding out of the top five would stretch the page and make the projector re-fit (zoom) mid-slide, so the board
// clips its own overflow; the padding keeps the row shadows from being cut off.
const BOARD_PAD = 10
const COUNT_DELAY_MS = 450
const COUNT_MS = 900
const REORDER_AFTER_MS = 1500
const REORDER_MS = 1100
// One chime per row as the board settles into its new order, so a big swing sounds like a run of them rather than one.
const POINTS_CHIME_MS = 110
// How long the drum roll runs for before the sting lands on it, and how far behind the sting the crowd comes in. Both
// How far behind the sting the crowd comes in, and how long the time's-up horn rings for. With the drum roll switched
// off the sting has no roll to land on, so it waits just past the end of the horn instead of playing over it.
const APPLAUSE_OFFSET_MS = 120
const HORN_TAIL_MS = 600

function ScoreCounter({ from, to, className }) {
  const value = useCountUp(from, to, { durationMs: COUNT_MS, delayMs: COUNT_DELAY_MS })
  return <span className={className}>{formatScore(value)}</span>
}

// The host screen re-renders four times a second (countdown) and every few seconds when scores are polled. The board
// only needs to redraw when a score, streak or point gain really changed, so it is skipped otherwise (`sig`).
const boardSignature = (players, gains) =>
  `${players.map((p) => `${p.id}:${p.total_score}:${p.streak ?? 0}:${p.nickname}`).join('|')}#${[...gains].join('|')}`

const AnimatedBoard = memo(function AnimatedBoard({ players, gains, effectsOn }) {
  const streaks = useMemo(() => new Map(players.map((p) => [p.id, p.streak ?? 0])), [players])
  const [phase, setPhase] = useState('before')
  useEffect(() => {
    const timer = setTimeout(() => setPhase('after'), REORDER_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  const rows = useMemo(() => {
    const now = rankPlayers(players)
    const before = rankPlayers(players.map((p) => ({ ...p, total_score: p.total_score - (gains.get(p.id) ?? 0) })))
    const beforeIndex = new Map(before.map((p, i) => [p.id, i]))
    const beforeRank = new Map(before.map((p) => [p.id, p.rank]))
    return now.map((p, i) => ({
      ...p,
      index: i,
      beforeIndex: beforeIndex.get(p.id) ?? i,
      beforeRank: beforeRank.get(p.id) ?? p.rank,
      gain: gains.get(p.id) ?? 0,
    }))
  }, [players, gains])

  // One chime per row that climbed, as the board slides into its new order, so a big swing sounds like a run of them.
  // Read through a ref on purpose: switching sound on part way through the slide must not set the whole board off again.
  const effectsOnRef = useRef(effectsOn)
  effectsOnRef.current = effectsOn
  useEffect(() => {
    if (phase !== 'after' || !effectsOnRef.current) return undefined
    const chimes = leaderboardChimes(rows.filter((r) => r.beforeRank - r.rank > 0).length, SHOWN)
    const timers = []
    for (let i = 0; i < chimes; i += 1) {
      timers.push(setTimeout(() => quizSound.play('points'), i * POINTS_CHIME_MS))
    }
    return () => timers.forEach(clearTimeout)
  }, [phase, rows])

  const visible = rows.filter((r) => r.index < SHOWN || r.beforeIndex < SHOWN)
  const height = Math.max(1, Math.min(SHOWN, rows.length)) * PITCH - ROW_GAP
  const after = phase === 'after'

  return (
    <ol className="relative mx-auto w-full max-w-4xl" style={{ height: height + BOARD_PAD * 2, margin: `${-BOARD_PAD}px auto`, overflowY: 'clip' }}>
      {visible.map((p) => {
        const position = after ? p.index : p.beforeIndex
        const rank = after ? p.rank : p.beforeRank
        const moved = p.beforeRank - p.rank
        const rising = after && moved > 0
        const falling = after && moved < 0
        const mood = rank === 1 && after ? 'dance' : rising ? 'happy' : falling ? 'sad' : 'idle'
        return (
          <li
            key={p.id}
            className="absolute inset-x-0"
            style={{
              top: BOARD_PAD,
              height: ROW_H,
              transform: `translateY(${position * PITCH}px)`,
              opacity: position < SHOWN ? 1 : 0,
              zIndex: rising ? 2 : 1,
              willChange: 'transform',
              // Only the real reorder glides. While the board is still settling on last round's order (scores can land a
              // moment after the screen opens) rows snap into place, otherwise they visibly shuffle twice.
              transition: after ? `transform ${REORDER_MS}ms cubic-bezier(0.22, 1, 0.36, 1), opacity 400ms ease` : 'none',
            }}
          >
            <div
              className={[
                'qz-rise flex h-full items-center gap-2 rounded-2xl border px-2 shadow-sm transition-colors duration-500 sm:gap-4 sm:px-5',
                rank === 1 ? 'border-orange-500 bg-orange-500/10' : rising ? 'border-green-600 bg-green-600/10' : falling ? 'border-red-600/60 bg-surface' : 'border-hairline bg-surface',
              ].join(' ')}
              style={{ animationDelay: `${Math.min(p.beforeIndex, SHOWN) * 70}ms` }}
            >
              <span className="w-8 shrink-0 text-center text-2xl font-bold sm:w-12 sm:text-3xl" aria-label={`Rank ${rank}`}>{MEDALS[rank - 1] ?? rank}</span>
              <Avatar name={p.nickname} avatarId={p.avatar_id} mood={mood} className="h-11 w-11 shrink-0 sm:h-14 sm:w-14" />
              <span className="min-w-0 flex-1 truncate text-xl font-bold sm:text-3xl">{p.nickname}</span>
              {(streaks.get(p.id) ?? 0) >= 3 && (
                <span className="qz-pop hidden items-center gap-1 rounded-full bg-orange-500/15 px-3 py-1 text-lg font-bold text-orange-500 sm:flex" aria-label={`${streaks.get(p.id)} in a row`}>
                  <span aria-hidden="true">🔥</span>
                  {streaks.get(p.id)}
                </span>
              )}
              {after && moved !== 0 && (
                <span
                  className={`qz-pop hidden items-center text-lg font-bold sm:flex ${moved > 0 ? 'text-green-600' : 'text-red-600'}`}
                  aria-label={moved > 0 ? `Up ${moved}` : `Down ${-moved}`}
                >
                  <span className="material-symbols-outlined" aria-hidden="true">{moved > 0 ? 'arrow_upward' : 'arrow_downward'}</span>
                  {Math.abs(moved)}
                </span>
              )}
              {p.gain > 0 && (
                <span className="qz-pop rounded-full bg-green-600/15 px-2 py-1 text-sm font-bold text-green-600 sm:px-3 sm:text-lg" style={{ animationDelay: `${COUNT_DELAY_MS - 150}ms` }}>
                  +{formatScore(p.gain)}
                </span>
              )}
              <ScoreCounter from={p.total_score - p.gain} to={p.total_score} className="w-20 shrink-0 text-right text-2xl font-bold tabular-nums sm:w-36 sm:text-4xl" />
            </div>
          </li>
        )
      })}
    </ol>
  )
}, (a, b) => a.sig === b.sig)

// Team scores: a bar per team, longest first. Teams with nobody on them are left out.
function TeamStandings({ teams, players, scoring, big = false }) {
  const ranked = useMemo(() => rankTeams({ teams, players, scoring }), [teams, players, scoring])
  const top = Math.max(1, ...ranked.map((t) => t.score))
  if (ranked.length === 0) return null
  return (
    <section className={`mx-auto w-full rounded-3xl border border-hairline bg-surface p-5 shadow-md ${big ? 'max-w-4xl' : 'max-w-4xl'}`} aria-label="Team standings">
      <h2 className="mb-3 text-lg font-bold uppercase tracking-[0.12em] text-ink-muted">Teams · {scoring === 'total' ? 'total score' : 'average score'}</h2>
      <ol className="flex flex-col gap-3">
        {ranked.map((t) => {
          const style = teamStyle(t.color)
          return (
            <li key={t.id} className="flex items-center gap-3">
              <span className="w-8 shrink-0 text-center text-2xl font-bold">{MEDALS[t.rank - 1] ?? t.rank}</span>
              <Avatar name={t.name} avatarId={t.avatarId} className={big ? 'h-14 w-14 shrink-0' : 'h-11 w-11 shrink-0'} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`truncate font-bold ${big ? 'text-3xl' : 'text-xl'}`}>{t.name}</span>
                  <span className={`shrink-0 font-bold tabular-nums ${big ? 'text-3xl' : 'text-xl'}`}>{formatScore(t.score)}</span>
                </div>
                <div className="mt-1 h-3 overflow-hidden rounded-full bg-hairline/60">
                  <div className={`h-full rounded-full transition-[width] duration-700 ${style.bg}`} style={{ width: `${(t.score / top) * 100}%` }} />
                </div>
                <div className="mt-0.5 text-xs text-ink-muted">{t.members} player{t.members === 1 ? '' : 's'}</div>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function LeaderboardScreen({ title, index, total, players, gains, question, onNext, busy, isLast, auto, teams, scoring, bracket, effectsOn }) {
  // If the round's points arrive a moment after the screen opens (for example after a page reload), start the replay again.
  const replayKey = [...gains.values()].join(',')
  const type = question?.type ?? 'multiple'
  const answerLabel = !question || type === 'poll'
    ? null
    : isChoiceType(type)
      ? question.options[question.correct_index]
      : type === 'numeric'
        ? String(Number(question.numeric_answer))
        : (question.accepted_answers ?? [])[0]

  return (
    <Stage
      title={title}
      chip={
        <Chip>
          <span className="sm:hidden">After Q{index + 1}</span>
          <span className="hidden sm:inline">After question {index + 1} of {total}</span>
        </Chip>
      }
      footer={
        <>
          <AutoAdvance auto={auto} />
          <ActionButton onClick={onNext} disabled={busy} icon="arrow_forward">{withCountdown(isLast ? 'Final results' : 'Next question', auto)}</ActionButton>
        </>
      }
    >
      <h1 className="text-center text-3xl font-bold sm:text-5xl">Leaderboard</h1>
      {bracket && bracket.matches.length > 0 && (
        isRoundEnd(index, bracket.length)
          ? <BracketBoard matches={bracket.matches} round={roundOfQuestion(index, bracket.length)} rounds={bracket.rounds} length={bracket.length} />
          : <p className="text-center text-lg font-semibold text-orange-500">Round {roundOfQuestion(index, bracket.length) + 1}{bracket.rounds ? ` of ${bracket.rounds}` : ''} · question {(index % bracket.length) + 1} of {bracket.length}</p>
      )}
      {teams.length > 0 && <TeamStandings teams={teams} players={players} scoring={scoring} />}
      <AnimatedBoard key={replayKey} sig={boardSignature(players, gains)} players={players} gains={gains} effectsOn={effectsOn} />
      {answerLabel && (
        <p className="mx-auto max-w-4xl text-center text-ink-muted">
          The answer to that one was <span className="font-bold text-ink-900"><MathText>{answerLabel}</MathText></span>.
        </p>
      )}
    </Stage>
  )
}

function downloadCsv(ranked, quizTitle) {
  const escape = (value) => `"${String(value).replace(/"/g, '""')}"`
  const rows = [['Rank', 'Nickname', 'Score'], ...ranked.map((p) => [p.rank, p.nickname, p.total_score])]
  const blob = new Blob([rows.map((r) => r.map(escape).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${(quizTitle || 'quiz').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-results.csv`
  link.click()
  URL.revokeObjectURL(url)
}

const PODIUM = [
  { place: 2, height: 'h-44 sm:h-56', block: 'qz-deep text-white', delay: 600 },
  { place: 1, height: 'h-60 sm:h-80', block: 'bg-gradient-to-b from-orange-500 to-orange-600 text-white', delay: 1000 },
  { place: 3, height: 'h-32 sm:h-40', block: 'border border-hairline bg-surface text-ink-900', delay: 200 },
]

export function FinishedScreen({ title, sessionId, players, teams, scoring, bracket }) {
  const ranked = useMemo(() => rankPlayers(players), [players])
  const byPlace = (place) => ranked[place - 1]
  const [cardOpen, setCardOpen] = useState(false)
  // A fragment wraps <Stage> so the modal renders outside it. useProjectorFit zooms Stage's <main> when the
  // standings overflow, and a position-fixed overlay inside a zoomed element is anchored to that element, not the
  // screen — which is exactly what happens on a busy finished screen, the one that wants a board card.
  return (
    <>
      <Stage
        title={title}
        chip={<Chip tone="accent">Final results</Chip>}
      footer={
        <>
          <ActionButton onClick={() => downloadCsv(ranked, title)} tone="muted" icon="download">Download results (CSV)</ActionButton>
          <ActionButton onClick={() => setCardOpen(true)} tone="muted" icon="share">Result card</ActionButton>
          <Link to="/admin/quizzes" className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-8 py-4 text-xl font-bold text-white no-underline shadow-md hover:bg-orange-600 hover:text-white">
            Back to admin
          </Link>
        </>
      }
    >
      {ranked.length > 0 && <Confetti />}
      <h1 className="text-center text-3xl font-bold sm:text-5xl">Final results</h1>
      <p className="text-center text-lg text-ink-muted">{ranked.length} player{ranked.length === 1 ? '' : 's'} took part</p>
      {teams.length > 0 && <TeamStandings teams={teams} players={players} scoring={scoring} big />}
      {bracket?.champion && <BracketPodium matches={bracket.matches} championId={bracket.champion} players={players} />}

      <div className="mx-auto flex w-full max-w-3xl items-end justify-center gap-2 sm:gap-5">
        {PODIUM.map(({ place, height, block, delay }) => {
          const p = byPlace(place)
          return (
            // min-w-0 is load-bearing: a flex item defaults to min-width auto, so one long nickname would
            // otherwise set a min-content floor, the columns would refuse to shrink, and the row would
            // overflow its max-w-3xl box — names colliding and the podium sliding off-centre.
            <div key={place} className="flex min-w-0 flex-1 flex-col items-center">
              {p && (
                <div className="qz-rise mb-3 flex w-full min-w-0 flex-col items-center gap-2 text-center" style={{ animationDelay: `${delay + 500}ms` }}>
                  {place === 1 && <span className="qz-float text-5xl" aria-hidden="true">👑</span>}
                  <Avatar name={p.nickname} avatarId={p.avatar_id} mood={place === 1 ? 'dance' : 'happy'} className={place === 1 ? 'h-20 w-20 sm:h-28 sm:w-28' : 'h-14 w-14 sm:h-20 sm:w-20'} />
                  <span className={`w-full truncate font-bold ${place === 1 ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'}`}>{p.nickname}</span>
                </div>
              )}
              <div
                className={`qz-grow flex w-full flex-col items-center rounded-t-3xl pt-4 shadow-lg ${height} ${block}`}
                style={{ animationDelay: `${delay}ms` }}
              >
                <span className="text-5xl font-bold">{place}</span>
                {p && <span className="text-xl font-semibold tabular-nums opacity-90">{formatScore(p.total_score)}</span>}
              </div>
            </div>
          )
        })}
      </div>

      <SponsorStrip placement="finish" />

      {ranked.length > 3 && (
        <ol className="mx-auto grid w-full max-w-4xl gap-3 sm:grid-cols-2">
          {ranked.slice(3).map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-hairline bg-surface px-4 py-3">
              <span className="w-8 text-center text-lg font-bold text-ink-muted">{p.rank}</span>
              <Avatar name={p.nickname} avatarId={p.avatar_id} mood="static" className="h-11 w-11" />
              <span className="min-w-0 flex-1 truncate text-lg font-semibold">{p.nickname}</span>
              <span className="text-lg font-bold tabular-nums">{formatScore(p.total_score)}</span>
            </li>
          ))}
        </ol>
      )}
      </Stage>
      {cardOpen && sessionId && (
        <ResultCardModal
          url={boardCardUrl(sessionId)}
          admin
          filename={cardFilename(title, 'quiz-results')}
          shareTitle={title}
          onClose={() => setCardOpen(false)}
        />
      )}
    </>
  )
}

export default function HostQuiz() {
  const { sessionId } = useParams()
  const [session, setSession] = useState(null)
  const [quizTitle, setQuizTitle] = useState('')
  const [questions, setQuestions] = useState([])
  const [players, setPlayers] = useState([])
  const [teams, setTeams] = useState([])
  const [answerSet, setAnswerSet] = useState({ questionId: null, rows: [] })
  // The answer order each question was drawn with, kept here so the stored answers can be read in the order on screen.
  const [optionOrders, setOptionOrders] = useState({})
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  // When the host's own screen first saw this question start (used for the countdown, so a host laptop
  // with a slightly wrong clock still counts down correctly). On a page reload we fall back to the server time.
  const startedRef = useRef({ key: '', ms: 0 })
  const autoKeyRef = useRef('')
  const [autoOn, setAutoOn] = useState(true)
  // When the current step (question, reveal, leaderboard...) first appeared on this screen; drives the auto-advance countdown.
  const enteredRef = useRef({ key: '', ms: 0 })
  // When this screen first saw the lobby fill up; the 10-second auto-start counts from here.
  const fullRef = useRef({ key: '', ms: 0 })
  // The latest game row and "a move is in flight" flag, read by advance(). Timers and live updates call advance() later
  // than the render that created them, so it must not rely on the values captured at that render.
  const sessionRef = useRef(null)
  const busyRef = useRef(false)

  const applySession = useCallback((row, live) => {
    const next = preserveSessionTheme(sessionRef.current, row)
    sessionRef.current = next
    setSession(next)
    if (row.full_at && fullRef.current.key !== row.full_at) {
      fullRef.current = { key: row.full_at, ms: live ? Date.now() : new Date(row.full_at).getTime() }
    }
    const enterKey = `${row.state}:${row.current_question_index}`
    if (enteredRef.current.key !== enterKey) enteredRef.current = { key: enterKey, ms: Date.now() }
    if (row.state === 'question') {
      const key = `${row.id}:${row.current_question_index}`
      if (startedRef.current.key !== key) {
        startedRef.current = { key, ms: live ? Date.now() : new Date(row.question_started_at).getTime() }
      }
    }
  }, [])

  const loadPlayers = useCallback(async () => {
    const { data } = await supabase.from('quiz_players').select('id, nickname, total_score, avatar_id, streak, team_id, bot_skill').eq('session_id', sessionId)
    if (data) setPlayers(data)
  }, [sessionId])

  // The countdown an open lobby is showing, plus when this screen heard it. Kept as "ms from receipt" rather than as a
  // start instant so a laptop whose clock is a minute out still counts down correctly.
  const [hostStart, setHostStart] = useState({ inMs: null, at: 0 })

  // An open quiz has no person to move it on, so this screen asks the server to apply whatever is due -- the same
  // decision, and the same compare-and-swap, as a player's poll and the pg_cron tick. Nothing is decided here: the
  // host screen is simply the watcher that is still there when every phone's tab has been closed.
  const keepClock = useCallback(async () => {
    if (!sessionRef.current?.autopilot) return
    try {
      const result = await hostOp('clock', sessionId)
      if (result.session) applySession(result.session, true)
      setHostStart({ inMs: result.startsInMs ?? null, at: Date.now() })
    } catch {
      // One missed step, not a page error: the next poll asks again.
    }
  }, [sessionId, applySession])

  // First load, then a slow poll as a safety net in case live updates drop.
  useEffect(() => {
    let cancelled = false
    async function loadAll(first) {
      const { data, error: loadError } = await supabase.from('quiz_sessions').select('*').eq('id', sessionId).maybeSingle()
      if (cancelled) return
      if (loadError) {
        setError('Could not load the game. Check your connection.')
        return
      }
      if (!data) {
        setNotFound(true)
        return
      }
      setError('')
      applySession(data, false)
      loadPlayers()
      if (first) {
        // The questions this game actually asks, in its drawn order, with each question's answers already moved into the order the
        // phones were given. A game that started before question banks has no frozen list, so it falls back to the quiz's own
        // questions in order, with their answers as written.
        const ids = Array.isArray(data.question_ids) && data.question_ids.length > 0 ? data.question_ids : null
        const [{ data: qs }, { data: quiz }] = await Promise.all([
          ids
            ? supabase.from('quiz_questions').select('*').in('id', ids)
            : supabase.from('quiz_questions').select('*').eq('quiz_id', data.quiz_id).order('position'),
          supabase.from('quizzes').select('title').eq('id', data.quiz_id).maybeSingle(),
        ])
        if (cancelled) return
        if (qs) {
          // Held in the order the game will ask, one slot per drawn question, so a slot's index is the game's own
          // current_question_index. A question deleted from the quiz while this game is running leaves a null in its slot
          // rather than being dropped: dropping it would shift every later question along by one and put a different
          // question on the projector than the phones are being asked. The phones look theirs up by id, so they are right
          // either way.
          setQuestions(shownSlots(ids ?? qs.map((q) => q.id), qs, data.option_orders ?? {}))
          setOptionOrders(data.option_orders ?? {})
        }
        if (data.team_mode) {
          const { data: teamRows } = await supabase.from('quiz_teams').select('*').eq('session_id', sessionId).order('position')
          if (!cancelled && teamRows) setTeams(teamRows)
        }
        if (quiz) setQuizTitle(quiz.title)
      }
    }
    loadAll(true)
    // The clock goes first, so the read that follows sees the step it may have just applied instead of the row from
    // before it. Sequential on purpose: two requests in flight at once would race each other onto the screen.
    const timer = setInterval(async () => {
      await keepClock()
      loadAll(false)
    }, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [sessionId, applySession, loadPlayers, keepClock])

  useEffect(() => {
    const channel = supabase
      .channel(`host-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quiz_sessions', filter: `id=eq.${sessionId}` }, (payload) => {
        if (payload.new?.id) applySession(payload.new, true)
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'quiz_players', filter: `session_id=eq.${sessionId}` }, () => {
        loadPlayers()
        // A ping as each player arrives, so the host can hear the lobby filling up. Bots are added in one burst, so
        // only one ping is let through at a time.
        if (!joinPingRef.current) return
        const now = Date.now()
        if (now - lastJoinPingRef.current < 250) return
        lastJoinPingRef.current = now
        quizSound.play('join')
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [sessionId, applySession, loadPlayers])

  const question = session && session.current_question_index >= 0 ? questions[session.current_question_index] : null
  const state = session?.state
  // The server owns every transition for an open quiz. This screen becomes a reader: its timers stand down so the
  // two engines cannot race, and the manual buttons stay for an admin who is actually here.
  const autopilot = session?.autopilot === true
  const questionId = question?.id

  // Answers to the current question: counted while it is open, and used for the bars and round points after it closes.
  useEffect(() => {
    if (!questionId || (state !== 'question' && state !== 'reveal' && state !== 'leaderboard')) return undefined
    let cancelled = false
    async function loadAnswers() {
      const { data } = await supabase
        .from('quiz_answers')
        .select('player_id, chosen_index, points_awarded, answered_at, answer_text, correct')
        .eq('session_id', sessionId)
        .eq('question_id', questionId)
      const order = optionOrders[questionId] ?? null
      if (!cancelled && data) setAnswerSet({ questionId, rows: data.map((a) => shownAnswer(a, order)) })
    }
    loadAnswers()
    if (state !== 'question') return () => { cancelled = true }
    const timer = setInterval(loadAnswers, 1500)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [sessionId, questionId, state, optionOrders])

  // A bracket game's matches. They change when a round is settled (as the game leaves a reveal), so the board is read
  // again a moment after every step, in case the settling finished just after the screen changed.
  const [bracketMatches, setBracketMatches] = useState([])
  const bracketOn = Boolean(session?.bracket_mode)
  useEffect(() => {
    if (!bracketOn || !['question', 'reveal', 'leaderboard', 'finished'].includes(state)) return undefined
    let cancelled = false
    const load = async () => {
      const { data } = await supabase.from('quiz_bracket_matches').select('*').eq('session_id', sessionId)
      if (!cancelled && data) setBracketMatches(data)
    }
    load()
    const timers = [setTimeout(load, 1200), setTimeout(load, 3500)]
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [bracketOn, state, session?.current_question_index, sessionId])

  // Refresh everyone's totals as soon as the reveal shows, so the leaderboard that follows starts from settled scores.
  useEffect(() => {
    if (state === 'reveal') loadPlayers()
  }, [state, loadPlayers])

  // The 250ms tick that drains the countdown rings. An open lobby needs it too, for its start clock.
  const openLobby = state === 'lobby' && autopilot
  useEffect(() => {
    const lobbyFull = state === 'lobby' && Boolean(session?.full_at)
    if (state !== 'question' && state !== 'reveal' && state !== 'leaderboard' && !lobbyFull && !openLobby) return undefined
    const timer = setInterval(() => setNowMs(Date.now()), 250)
    return () => clearInterval(timer)
  }, [state, session?.full_at, openLobby])

  // After the reveal and after the leaderboard the game moves on by itself, so the host does not have to keep
  // clicking. The last leaderboard finishes the game. The server ignores a repeat, so a click at the same moment is harmless.
  useEffect(() => {
    if (autopilot || !autoOn || (state !== 'reveal' && state !== 'leaderboard')) return undefined
    // The answer is held back while the roll plays, so the time to read it only starts once it is up.
    const wait = AUTO_ADVANCE_MS + (state === 'reveal' ? holdMsRef.current : 0)
    const timer = setTimeout(() => advance(), wait)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOn, state, session?.current_question_index])

  // A full lobby starts by itself after 10 seconds (the host can press Start sooner, or pause this).
  useEffect(() => {
    if (autopilot || !autoOn || state !== 'lobby' || !session?.full_at) return undefined
    const wait = Math.max(0, FULL_LOBBY_COUNTDOWN_MS - (Date.now() - fullRef.current.ms))
    const timer = setTimeout(() => advance(), wait)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOn, state, session?.full_at])

  async function advance() {
    const current = sessionRef.current
    if (busyRef.current || !current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const { session: next } = await hostAction('advance', {
        sessionId,
        expectedState: current.state,
        expectedIndex: current.current_question_index,
      })
      applySession(next, true)
    } catch (e) {
      if (e.status === 409 && e.data?.session) applySession(e.data.session, true)
      else setError(e.message)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const paused = Boolean(session?.paused_at)
  // Host controls (kick, lock, pause, extra time, skip, rename). They share the "one move at a time" guard with advance().
  async function runOp(op, extra = {}, onStep = false) {
    const current = sessionRef.current
    if (busyRef.current || !current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      const body = onStep ? { expectedState: current.state, expectedIndex: current.current_question_index, ...extra } : extra
      const result = await hostOp(op, sessionId, body)
      if (result.session) applySession(result.session, true)
      if (op === 'kick' || op === 'rename' || op === 'addBots' || op === 'removeBots') loadPlayers()
    } catch (e) {
      if (e.status === 409 && e.data?.session) applySession(e.data.session, true)
      else setError(e.message)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  // Test bots answer by themselves: while a question is open, ask the server about once a second to play for any bot
  // that has finished thinking. Answers are worked out on the server, so a slow or repeated call changes nothing.
  const hasBots = players.some((p) => p.bot_skill)
  const questionIndex = session?.current_question_index
  useEffect(() => {
    if (state !== 'question' || !hasBots) return undefined
    let cancelled = false
    const play = () => {
      if (!cancelled) hostOp('botsPlay', sessionId, { expectedState: 'question', expectedIndex: questionIndex }).catch(() => {})
    }
    play()
    const timer = setInterval(play, 1000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [state, hasBots, questionIndex, sessionId])

  // The game menu in the top corner: end the game early, or delete it (from any screen).
  const navigate = useNavigate()
  const menu = {
    state: session?.state,
    canEnd: Boolean(session) && session.state !== 'lobby' && session.state !== 'finished',
    busy,
    onEnd: () => runOp('end', {}, true),
    onDelete: async () => {
      try {
        await deleteQuizSession(sessionId)
        navigate('/admin/quizzes')
      } catch (e) {
        setError(e.message)
      }
    },
  }

  const playerCountRef = useRef(0)
  playerCountRef.current = players.length

  // Keyboard shortcuts for the person at the laptop: Space moves on, P pauses, L locks the lobby, + adds time.
  useEffect(() => {
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target
      if (target && (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(target.tagName) || target.isContentEditable)) return
      const current = sessionRef.current
      if (!current) return
      const key = e.key.toLowerCase()
      if (key === ' ') {
        e.preventDefault()
        if (current.state === 'lobby' && playerCountRef.current === 0) return
        advance()
      } else if (key === 'p' && current.state === 'question') runOp(current.paused_at ? 'resume' : 'pause', {}, true)
      else if (key === 'l' && current.state === 'lobby') runOp(current.locked ? 'unlock' : 'lock')
      else if ((key === '+' || key === '=') && current.state === 'question') runOp('extend', {}, true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const remaining = question
    ? secondsRemaining({
        startedAtMs: startedRef.current.ms,
        timeLimitSeconds: question.time_limit_seconds,
        nowMs,
        bonusMs: session.time_bonus_ms ?? 0,
        pausedMs: session.paused_total_ms ?? 0,
        frozenElapsedMs: elapsedAtPauseMs(session),
      })
    : 0
  // Only count answers that belong to the question on screen (a leftover set from the previous question must not close this one).
  const answers = useMemo(() => (answerSet.questionId === questionId ? answerSet.rows : []), [answerSet, questionId])
  const everyoneAnswered = players.length > 0 && answers.length >= players.length
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players])
  const gains = useMemo(() => new Map(answers.map((a) => [a.player_id, a.points_awarded])), [answers])

  // Close the question by itself when time runs out or everyone has answered. The server ignores a repeat.
  useEffect(() => {
    if (autopilot || state !== 'question' || !question) return
    if (remaining > 0 && !everyoneAnswered) return
    const key = `${sessionId}:${session.current_question_index}`
    if (autoKeyRef.current === key) return
    autoKeyRef.current = key
    advance()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, remaining, everyoneAnswered])

  // ---- Sound: music in the lobby and during questions, a tick at the end, stings at each step ----
  const soundCfg = sanitizeTheme(session?.theme).sound
  // The countdown re-renders this screen four times a second and sanitizeTheme hands back a fresh object every time, so
  // the engine is told what this quiz wants by what it cleaned, not by the object it came back in.
  const soundKey = JSON.stringify(soundCfg)
  const soundPrefs = useSyncExternalStore(quizSound.subscribe, quizSound.getSnapshot)
  const effectsOn = soundCfg.effects && soundPrefs.unlocked && !soundPrefs.muted
  // What the answer waits for: the whole reveal is timed off the roll that is really going to play, so switching the
  // roll off, or swapping in an imported one of a different length, cannot leave the answer going up on its own.
// Read by the auto-advance timer, which is set up once per state and so cannot see the hold computed further down.
const holdMsRef = useRef(0)
const drumrollOn = effectsOn && effectOn(soundCfg, 'drumroll')
const holdMs = effectsOn ? revealHoldMs(soundCfg, quizSound.customEffectMs('drumroll')) : 0
holdMsRef.current = holdMs
  // Null unless this quiz is playing the admin's own track, and null again if this device does not have it.
  const [musicAddress, setMusicAddress] = useState(null)
  const rightShare = answers.length > 0 ? Math.round((answers.filter((a) => a.correct === true).length / answers.length) * 100) : 0
const rightShareRef = useRef(0)
rightShareRef.current = rightShare
  const questionType = question?.type ?? 'multiple'
  const prevStateRef = useRef(null)
  // The realtime join handler subscribes once, so it reads these on every render rather than being resubscribed.
  const joinPingRef = useRef(false)
  const lastJoinPingRef = useRef(0)
  joinPingRef.current = effectsOn && state === 'lobby'

  useEffect(() => {
    // Any click on the page counts as the "allow sound" click the browser needs.
    const unlock = () => quizSound.unlock()
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      quizSound.stopMusic()
      quizSound.clearCustomEffects()
      quizSound.releaseCustomMusic()
    }
  }, [])

  useEffect(() => {
    // The engine needs to know what this quiz wants before the first sound is asked for.
    quizSound.setSoundConfig(soundCfg)
    // Imported effects are read and decoded once here, while the lobby is still filling, rather than at the moment of a
    // reveal. A clip this device does not have simply comes back empty and the built-in sound plays instead.
    quizSound.loadCustomEffects(soundCfg.custom.effects, quizAudio.get)
    // The track is streamed rather than decoded, so the engine is handed an address once the library has made one. It
    // stays null for every quiz that is not using an imported track, and for one this device has lost.
    let live = true
    const wanted = soundCfg.music === 'custom' ? soundCfg.custom.music : null
    quizAudio.url(wanted).then((address) => {
      if (live) setMusicAddress(address)
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundKey])

  useEffect(() => {
    const playing = soundCfg.music !== 'off' && (state === 'lobby' || state === 'question') && !paused
    // 'custom' with nothing to stream is not playing: the engine ignores it, so an imported track this device has lost
    // means a quiet lobby rather than an error on the projector.
    if (playing) quizSound.startMusic(soundCfg.music, { quiet: state === 'question', address: musicAddress })
    else quizSound.stopMusic()
  }, [soundCfg.music, musicAddress, state, paused, soundPrefs.unlocked])

  useEffect(() => {
    const prev = prevStateRef.current
    prevStateRef.current = state ?? null
    if (!soundCfg.effects || !state) return undefined
    const name = stateSound(prev, state)
    if (name) quizSound.play(name)
    const timers = []
    // Answering is a short piece of theatre: the horn marks time running out, a drum roll builds while the answer is
    // put up, and the sting lands as the roll does. The crowd only joins a round most people got right. With the roll
    // switched off there is nothing to build to, so the sting waits just past the end of the horn rather than landing
    // on top of it: the answer still goes up at once, only the sting is held.
    const stingMs = drumrollOn ? holdMs : HORN_TAIL_MS
    if (state === 'reveal' && prev === 'question' && questionType !== 'poll') {
      if (drumrollOn) timers.push(setTimeout(() => quizSound.play('drumroll'), DRUMROLL_START_MS))
      timers.push(setTimeout(() => quizSound.play(revealSting(rightShareRef.current)), stingMs))
      timers.push(setTimeout(() => {
        const cheer = applauseSound(rightShareRef.current)
        if (cheer) quizSound.play(cheer)
      }, stingMs + APPLAUSE_OFFSET_MS))
    }
    // Finished: the fanfare leads and the crowd comes in just behind it.
    if (state === 'finished') timers.push(setTimeout(() => quizSound.play('applause'), 400))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  useEffect(() => {
    if (state !== 'question' || paused || !soundCfg.effects) return
    const name = tickSound(remaining)
    if (name) quizSound.play(name)
  }, [remaining, state, paused, soundCfg.effects])

  if (notFound) {
    return (
      <Stage title="">
        <h1 className="mt-20 text-center text-3xl font-bold">Game not found</h1>
        <Link to="/admin/quizzes" className="text-center underline">Back to admin</Link>
      </Stage>
    )
  }
  if (!session || (session.state !== 'lobby' && session.state !== 'finished' && questions.length === 0)) {
    return (
      <Stage title="">
        <p className="mt-20 text-center text-2xl text-ink-muted">{error || 'Loading…'}</p>
      </Stage>
    )
  }

  const isLast = session.current_question_index >= questions.length - 1
  const auto = {
    // Never advertise a countdown this screen is not going to act on.
    on: autoOn && !autopilot,
    toggle: () => setAutoOn((on) => !on),
    secondsLeft: autoSecondsLeft({
      enteredMs: enteredRef.current.ms,
      nowMs,
      totalMs: AUTO_ADVANCE_MS + (state === 'reveal' ? holdMs : 0),
    }),
  }
  const counts = question ? question.options.map((_, i) => answers.filter((a) => a.chosen_index === i).length) : []
  const shared = { title: quizTitle, index: session.current_question_index, total: questions.length, busy }
  let screen
  if (session.state === 'lobby') {
    const fullLeft = session.full_at
      ? autoSecondsLeft({ enteredMs: fullRef.current.ms, nowMs, totalMs: FULL_LOBBY_COUNTDOWN_MS })
      : null
    screen = (
      <Lobby
        session={session}
        title={quizTitle}
        players={players}
        questionCount={questions.length}
        onStart={advance}
        busy={busy}
        maxPlayers={session.max_players}
        fullLeft={fullLeft}
        auto={auto}
        autopilot={autopilot}
        startsIn={autopilot && hostStart.inMs != null ? hostStart.inMs - (nowMs - hostStart.at) : null}
        teams={teams}
        locked={Boolean(session.locked)}
        onToggleLock={() => runOp(session.locked ? 'unlock' : 'lock')}
        onKick={(player, block) => runOp('kick', { playerId: player.id, block })}
        onRename={(player) => runOp('rename', { playerId: player.id })}
        onAddBots={(count, skill) => runOp('addBots', { count, skill })}
        onRemoveBots={() => runOp('removeBots')}
        onSetBracket={(change) => runOp('setBracket', { enabled: session.bracket_mode, length: session.bracket_length, botSkill: session.bracket_bot_skill, ...change })}
      />
    )
  } else if (session.state === 'question' && question) {
    screen = (
      <QuestionScreen
        {...shared}
        question={question}
        optionOrder={optionOrders[question.id] ?? null}
        remaining={remaining}
        answered={answers.length}
        playerCount={players.length}
        onEnd={advance}
        paused={paused}
        onTogglePause={() => runOp(paused ? 'resume' : 'pause', {}, true)}
        onExtend={() => runOp('extend', {}, true)}
        canExtend={(session.time_bonus_ms ?? 0) < 60000}
        onSkip={() => runOp('skip', {}, true)}
      />
    )
  } else if (session.state === 'reveal' && question) {
    screen = (
      <RevealScreen
        {...shared}
        key={question.id}
        question={question}
        counts={counts}
        answers={answers}
        playersById={playersById}
        questionStartedAt={session.question_started_at}
        playerCount={players.length}
        onNext={advance}
        isLast={isLast}
        auto={auto}
        holdMs={holdMs}
        explanation={question.explanation || null}
      />
    )
  } else if (session.state === 'leaderboard') {
    screen = <LeaderboardScreen {...shared} players={players} gains={gains} question={question} onNext={advance} isLast={isLast} auto={auto} teams={teams} scoring={session.team_scoring} effectsOn={effectsOn} bracket={session.bracket_mode ? { length: session.bracket_length, rounds: session.bracket_rounds, matches: bracketMatches } : null} />
  } else {
    screen = <FinishedScreen title={quizTitle} sessionId={sessionId} players={players} teams={teams} scoring={session.team_scoring} bracket={session.bracket_mode ? { champion: session.bracket_champion, matches: bracketMatches } : null} />
  }

  return (
    <CharacterCastContext.Provider value={session.characters}>
      <QuizThemeScope theme={session.theme}>
        <HostMenuProvider value={menu}>{screen}</HostMenuProvider>
        {error && (
          <div role="alert" className="fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-2xl bg-danger px-5 py-3 text-white shadow-lg">
            {error}
          </div>
        )}
      </QuizThemeScope>
    </CharacterCastContext.Provider>
  )
}
