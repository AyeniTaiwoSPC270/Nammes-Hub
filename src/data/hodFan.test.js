import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

// These are wiring checks, not behaviour tests: the pages cannot be rendered without a Supabase
// project, and the thing that breaks quietly is a page that forgets the second kill switch or a card
// that stops offering the album link.
const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')

describe('HOD fan pages', () => {
  for (const page of ['HodVote', 'HodPredict', 'HodLeaderboard']) {
    it(`${page} redirects when hod_fan is off`, () => {
      const source = read(`src/pages/${page}.jsx`)
      expect(source).toContain('useHodFanFlag')
      expect(source).toContain('<Navigate to="/hod-games" replace />')
    })
  }

  it('the vote page reads its ballot through the balloted query', () => {
    expect(read('src/pages/HodVote.jsx')).toContain('useVotePageQuery')
    expect(read('src/components/hod/PotmVote.jsx')).toContain('submitHodVote')
  })

  it('the predict page does not own a second copy of the level list', () => {
    const source = read('src/components/hod/PredictionBoard.jsx')
    // The list may be imported next to other rules from the same module, but it must come from there.
    expect(source).toMatch(/PREDICTION_LEVELS[^}]*} from '\.\.\/\.\.\/\.\.\/api\/_lib\/hodFan\.js'/)
    expect(source).not.toMatch(/\[\s*100\s*,\s*200/)
  })

  it('a fixture row offers the album link in a new tab and a predict link on scheduled rows', () => {
    const source = read('src/components/hod/MatchRow.jsx')
    expect(source).toContain("target=\"_blank\"")
    expect(source).toContain('rel="noreferrer noopener"')
    expect(source).toContain('match.photo_url')
    expect(source).toContain('predictTo')
  })

  it('the Fans tab is one of the admin bodies', () => {
    expect(read('src/features/admin/pages/AdminHodGames.jsx')).toContain("fans: HodFansBody")
  })
})
