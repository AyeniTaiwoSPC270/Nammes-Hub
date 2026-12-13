import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Button from '../../../../components/ui/Button'
import { HOD_QUERY_KEY, saveMatchSegments, useMatchSegmentsQuery } from '../../../../data/hod'
import { formatScore, presetFor, segmentPlural, segmentTotals } from '../../../../../api/_lib/hodPresets.js'
import { cleanSeats, seatsToTotals } from '../../../../../api/_lib/hodBoardGames.js'
import { seatLabel } from '../../../../components/hod/sport/seats'

const CHESS_VALUES = [
  { value: '1', label: '1' },
  { value: '0.5', label: '½' },
  { value: '0', label: '0' },
]

/** One seat's current entry, so a half-typed box does not lose the player already chosen. */
function seatOf(seats, side, rep) {
  return (seats ?? []).find((seat) => seat.side === side && seat.rep === rep) ?? null
}

function withSeat(seats, side, rep, patch) {
  const existing = seatOf(seats, side, rep) ?? { side, rep }
  const merged = { ...existing, ...patch }
  return [...(seats ?? []).filter((seat) => !(seat.side === side && seat.rep === rep)), merged]
}

/**
 * The segment sheet: halves, quarters, sets, boards, maps or games, whichever this sport calls them.
 *
 * It writes the detail, then hands the derived total back to the score boxes. Publishing the result stays the
 * desk's own Save, so a half-filled sheet is never promoted to a final score by the act of saving a segment.
 *
 * Three sports do not fit a home/away number grid, and that is the point rather than an exception:
 * chess is 1 / ½ / 0 per board, scrabble is a score per rep, and ludo is a finishing place per seat. All three
 * write the same rows, so the public page and the desk read one answer.
 */
export default function MatchSegmentSheet({ match, sport, teams = [], onTotals }) {
  const preset = presetFor(sport?.preset)
  const query = useMatchSegmentsQuery(match.id)
  const queryClient = useQueryClient()
  const [rows, setRows] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const saved = query.data
  const defaultCount = preset.segments.count
  const max = Math.max(defaultCount, 1, preset.segments.max ?? defaultCount)
  const isChess = preset.slug === 'chess'
  const isLudo = preset.slug === 'ludo'
  const isBoardGame = isLudo || preset.slug === 'scrabble'
  const reps = Math.max(1, Math.min(15, Number(sport?.representatives) || preset.representatives || 1))

  const home = teams.find((team) => team.id === match.home_team_id) ?? null
  const away = teams.find((team) => team.id === match.away_team_id) ?? null
  const sides = [
    { side: 'home', team: home },
    { side: 'away', team: away },
  ]
  const roster = { home: home?.players ?? [], away: away?.players ?? [] }

  useEffect(() => {
    if (!saved) return
    // Pad to the sport's normal shape so the desk always has four quarter boxes, five board boxes and so on,
    // but never shrink a sheet that has more rows than the default.
    const count = Math.max(defaultCount, saved.length)
    setRows(
      Array.from({ length: count }, (_, index) => {
        const row = saved.find((entry) => entry.segment_no === index + 1)
        return { home: row?.home ?? '', away: row?.away ?? '', seats: row?.seats ?? [] }
      }),
    )
  }, [match.id, saved, defaultCount])

  if (defaultCount === 0) return null

  const step = isChess ? 0.5 : 1
  const totals = segmentTotals(preset.slug, rows)

  function setCell(index, side, value) {
    setRows((previous) =>
      previous.map((row, position) => (position === index ? { ...row, [side]: value } : row)),
    )
    setMessage('')
  }

  /** A board game's totals are derived from its seats, never typed, so the two can never disagree. */
  function setSeat(index, side, rep, patch) {
    setRows((previous) =>
      previous.map((row, position) => {
        if (position !== index) return row
        const seats = withSeat(row.seats, side, rep, patch)
        const derived = seatsToTotals(cleanSeats(seats, { reps, roster }), preset.slug)
        return {
          ...row,
          seats,
          home: derived ? String(derived.home) : '',
          away: derived ? String(derived.away) : '',
        }
      }),
    )
    setMessage('')
  }

  async function save() {
    setError('')
    setMessage('')
    // A ludo table has one 1st, one 2nd, one 3rd and one 4th. Two seats sharing a place is a data-entry slip
    // that would silently pay one of them the wrong points.
    if (isLudo) {
      for (const [index, row] of rows.entries()) {
        const places = (row.seats ?? []).map((seat) => seat.place).filter((place) => place != null)
        if (new Set(places).size !== places.length) {
          setError(`Game ${index + 1} has two seats in the same place. Each place belongs to one player.`)
          return
        }
      }
    }

    setSaving(true)
    try {
      const stored = await saveMatchSegments({
        matchId: match.id,
        segments: rows.map((row) => ({ home: row.home, away: row.away, seats: row.seats ?? [] })),
        reps,
        roster,
      })
      await queryClient.invalidateQueries({ queryKey: HOD_QUERY_KEY })
      const derived = segmentTotals(preset.slug, stored)
      if (!derived) {
        setError(`Enter at least one ${preset.segments.label.toLowerCase()} before saving.`)
        return
      }
      onTotals({ home: String(derived.home), away: String(derived.away) })
      setMessage(
        `${segmentPlural(preset.slug)} saved — total is ${formatScore(derived.home)}–${formatScore(derived.away)}. Press Save final to publish.`,
      )
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="mt-3 border-t border-hairline pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand">
        {preset.segments.label} sheet {saved?.length ? `· ${saved.length} recorded` : ''}
      </summary>

      <div className="mt-2 flex flex-col gap-3">
        {rows.map((row, index) => (
          <div key={index} className="rounded-md border border-hairline p-2">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[.04em] text-ink-muted">
                {preset.segments.label} {index + 1}
              </span>
              {isBoardGame && (
                <span className="font-mono text-xs font-bold tabular-nums text-ink-900">
                  {formatScore(row.home)}–{formatScore(row.away)}
                </span>
              )}
            </div>

            {isBoardGame ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {sides.map(({ side, team }) => (
                  <div key={side} className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-ink-900">{team?.name ?? side}</span>
                    {Array.from({ length: reps }, (_, index2) => {
                      const rep = index2 + 1
                      const seat = seatOf(row.seats, side, rep) ?? { side, rep }
                      return (
                        <div key={rep} className="flex items-center gap-1">
                          <select
                            aria-label={`${team?.name ?? side} rep ${rep} player`}
                            value={seat.playerId ?? ''}
                            onChange={(event) => setSeat(index, side, rep, { playerId: event.target.value || undefined })}
                            className="min-h-9 min-w-0 flex-1 rounded-md border border-hairline bg-surface px-1.5 py-1 text-xs text-ink"
                          >
                            <option value="">{seatLabel(seat, roster)}</option>
                            {(team?.players ?? []).map((player) => (
                              <option key={player.id} value={player.id}>
                                {player.full_name}
                              </option>
                            ))}
                          </select>
                          {isLudo ? (
                            <select
                              aria-label={`${seatLabel(seat, roster)} finishing place`}
                              value={seat.place ?? ''}
                              onChange={(event) =>
                                setSeat(index, side, rep, {
                                  place: event.target.value === '' ? undefined : Number(event.target.value),
                                })
                              }
                              className="h-9 w-16 shrink-0 rounded-md border border-hairline bg-surface text-center text-sm font-bold text-ink-900"
                            >
                              <option value="">—</option>
                              {[1, 2, 3, 4].map((place) => (
                                <option key={place} value={place}>
                                  {place}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="number"
                              min="0"
                              step="1"
                              inputMode="numeric"
                              aria-label={`${seatLabel(seat, roster)} score`}
                              value={seat.score ?? ''}
                              onChange={(event) =>
                                setSeat(index, side, rep, {
                                  score: event.target.value === '' ? undefined : Number(event.target.value),
                                })
                              }
                              className="h-9 w-16 shrink-0 rounded-md border border-hairline bg-surface text-center text-sm font-bold text-ink-900"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {isChess ? (
                  sides.map(({ side }) => (
                    <div key={side} className="flex items-center gap-1">
                      <span className="w-8 text-[11px] font-semibold uppercase text-ink-muted">{side}</span>
                      {CHESS_VALUES.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={String(row[side]) === option.value}
                          onClick={() => setCell(index, side, option.value)}
                          className={[
                            'h-9 w-9 rounded-md border text-sm font-bold',
                            String(row[side]) === option.value
                              ? 'border-brand bg-surface-low text-brand'
                              : 'border-hairline bg-surface text-ink-muted',
                          ].join(' ')}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  ))
                ) : (
                  <>
                    <input
                      type="number"
                      min="0"
                      step={step}
                      inputMode="decimal"
                      aria-label={`${preset.segments.label} ${index + 1} home`}
                      value={row.home}
                      onChange={(event) => setCell(index, 'home', event.target.value)}
                      className="h-11 w-16 rounded-md border border-hairline bg-surface text-center text-base font-bold text-ink-900"
                    />
                    <span className="text-ink-muted">–</span>
                    <input
                      type="number"
                      min="0"
                      step={step}
                      inputMode="decimal"
                      aria-label={`${preset.segments.label} ${index + 1} away`}
                      value={row.away}
                      onChange={(event) => setCell(index, 'away', event.target.value)}
                      className="h-11 w-16 rounded-md border border-hairline bg-surface text-center text-base font-bold text-ink-900"
                    />
                  </>
                )}
              </div>
            )}
          </div>
        ))}

        {rows.length < max && (
          <button
            type="button"
            onClick={() => setRows((previous) => [...previous, { home: '', away: '', seats: [] }])}
            className="inline-flex min-h-9 w-fit items-center gap-1 text-xs font-semibold text-brand hover:text-brand-orange"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              add
            </span>
            Add {preset.segments.label.toLowerCase()}
          </button>
        )}

        <p className="text-xs text-ink-muted">
          {isBoardGame
            ? isLudo
              ? '1st is worth 4 points, 2nd 3, 3rd 2 and 4th 1. Each level’s game total is its reps’ points added together.'
              : 'Each rep’s raw score. The level’s total is their sum.'
            : preset.total === 'segmentsWon'
              ? `The match score is ${preset.segments.label.toLowerCase()}s won.`
              : `The match score is the sum of the ${preset.segments.label.toLowerCase()}s.`}
          {totals ? ` Currently ${formatScore(totals.home)}–${formatScore(totals.away)}.` : ''}
          {preset.segments.target ? ` A ${preset.segments.label.toLowerCase()} is first to ${preset.segments.target}.` : ''}
        </p>

        {error && <p className="text-sm text-danger">{error}</p>}
        {message && <p className="text-sm text-success">{message}</p>}

        <Button
          size="sm"
          variant="secondary"
          loading={saving}
          // Before the stored sheet arrives `rows` is empty, and saving then would clear the match's segments.
          disabled={query.isLoading}
          onClick={save}
        >
          Save {segmentPlural(preset.slug).toLowerCase()}
        </Button>
      </div>
    </details>
  )
}
