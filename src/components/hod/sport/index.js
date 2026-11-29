import AthleticsEventSheet from './AthleticsEventSheet'
import BasketballBoxScore from './BasketballBoxScore'
import ChessBoards from './ChessBoards'
import CodMapSeries from './CodMapSeries'
import EfootballLadder from './EfootballLadder'
import FifaTieCard from './FifaTieCard'
import FootballMatchday from './FootballMatchday'
import LudoGamePoints from './LudoGamePoints'
import ScrabbleWordBoard from './ScrabbleWordBoard'
import VolleyballSetLadder from './VolleyballSetLadder'

/**
 * Layout id to the component that draws that sport's primary section. The map is keyed by the ids in
 * `src/lib/sportLayout.js`; a test asserts the two lists agree, so a layout cannot be added without a body.
 */
export const SPORT_LAYOUT_BODIES = {
  matchday: FootballMatchday,
  boxscore: BasketballBoxScore,
  setladder: VolleyballSetLadder,
  boards: ChessBoards,
  wordboard: ScrabbleWordBoard,
  gamepoints: LudoGamePoints,
  tiecard: FifaTieCard,
  ladder: EfootballLadder,
  mapseries: CodMapSeries,
  eventsheet: AthleticsEventSheet,
}
