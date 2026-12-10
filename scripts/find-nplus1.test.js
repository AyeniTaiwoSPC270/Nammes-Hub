import { describe, expect, it } from 'vitest'
import { scanSource } from './find-nplus1.mjs'

describe('the n+1 scanner', () => {
  it('catches an await inside a for body', () => {
    const source = ['for (const id of ids) {', '  const { data } = await supabase.from("profiles").select("id")', '}'].join('\n')

    expect(scanSource(source)).toHaveLength(1)
  })

  it('catches a one-line loop with the call on the same line', () => {
    expect(scanSource('for (const id of ids) await supabase.rpc("x", { id })')).toHaveLength(1)
  })

  it('catches an async map, which is the other shape this codebase uses', () => {
    const source = ['const rows = await Promise.all(', '  ids.map(async (id) => {', '    return await supabaseAdmin.from("x").select("id")', '  }),', ')'].join('\n')

    expect(scanSource(source)).toHaveLength(1)
  })

  it('ignores an await outside any loop', () => {
    expect(scanSource('const { data } = await supabase.from("profiles").select("id")')).toEqual([])
  })

  it('ignores a loop that awaits something other than Supabase', () => {
    const source = ['for (const fn of fns) {', '  await fn()', '}'].join('\n')

    expect(scanSource(source)).toEqual([])
  })

  it('reports both the loop line and the call line, so the hit can be found by eye', () => {
    const source = ['for (const id of ids) {', '  const x = 1', '  await supabase.from("t").select("id")', '}'].join('\n')
    const [hit] = scanSource(source)

    expect(hit).toMatchObject({ loopLine: 1, callLine: 3 })
  })
})
