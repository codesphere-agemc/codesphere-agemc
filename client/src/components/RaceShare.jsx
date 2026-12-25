import ShareButton from './ShareButton';
import { RACE_PATH, raceShareText, rankShareText } from '../lib/season';

// Share the half-year race, and (for members on the board) their own rank.
// `data` is GET /leaderboard/season. `up` opens the menus above the buttons.
export default function RaceShare({ data, up = false, className = '' }) {
  if (!data?.season) return null;
  const race = raceShareText(data.season);
  const mine = rankShareText(data.me, data.season);
  const where = up ? 'opens-up' : '';
  return (
    <div className={`sr-share ${className}`}>
      <ShareButton className={where} title={race.title} text={race.text} path={RACE_PATH} label="Share" />
      {mine && <ShareButton className={`${where} sr-share-rank`} title={mine.title} text={mine.text} path={RACE_PATH} label="Share my rank" />}
    </div>
  );
}
