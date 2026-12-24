import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';

// Open-source contributors to the CodeSphere repository, ranked by the
// server from real GitHub pull requests (GET /api/leaderboard/opensource).
// Each row: { name, github, mergedPRs, openPRs, totalPRs, xp, rank }.
// Every merged PR earns XP (60, double a Hard bug), which also counts in
// total XP and the half-year race.

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

function GithubAvatar({ person, size = 'md' }) {
  return (
    <span className={`lb-avatar lb-avatar-${size} lb-avatar-gh`} aria-hidden="true">
      {initials(person.name)}
      <img
        src={`https://github.com/${person.github}.png?size=96`}
        alt=""
        loading="lazy"
        onError={(event) => { event.currentTarget.style.display = 'none'; }}
      />
    </span>
  );
}

// compact: smaller version for the side-by-side view on the Leaderboard page.
export default function OpenSourceContributors({ compact = false }) {
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    apiRequest('/leaderboard/opensource')
      .then((result) => { if (!cancelled) { setError(''); setData(result); } })
      .catch((err) => !cancelled && setError(err.message));
    return () => { cancelled = true; };
  }, []);

  const ranked = data?.rows || [];
  const me = data?.me;

  const query = search.trim().toLowerCase();
  const filtered = ranked.filter(
    (p) => p.name.toLowerCase().includes(query) || p.github.toLowerCase().includes(query),
  );
  const podium = ranked.slice(0, 3);
  const totalPRs = data?.totals?.mergedPRs ?? ranked.reduce((sum, p) => sum + p.mergedPRs, 0);
  const totalXp = data?.totals?.xp ?? ranked.reduce((sum, p) => sum + (p.xp || 0), 0);
  const totalCommits = data?.totals?.commits ?? ranked.reduce((sum, p) => sum + (p.commits || 0), 0);
  const contributorCount = data?.totals?.contributors ?? ranked.length;

  return (
    <div className={`lb-os ${compact ? 'is-compact' : ''}`}>
      <div className="lb-os-intro">
        <h2>
          <i className="bi bi-github" aria-hidden="true" /> {compact ? 'Open Source' : 'Hall of Contributors'}
        </h2>
        <p>
          {compact
            ? 'Merged pull requests to the CodeSphere website'
            : 'Students who improve the CodeSphere website itself through open-source pull requests on GitHub.'}
        </p>
      </div>

      <div className="lb-os-summary">
        <div><i className="bi bi-people" aria-hidden="true" /><strong>{contributorCount}</strong><span>contributors</span></div>
        <div><i className="bi bi-git" aria-hidden="true" /><strong>{totalPRs}</strong><span>merged PRs</span></div>
        <div><i className="bi bi-git" aria-hidden="true" /><strong>{totalCommits}</strong><span>commits</span></div>
        <div><i className="bi bi-stars" aria-hidden="true" /><strong>{totalXp}</strong><span>XP earned</span></div>
      </div>

      {me && (
        <p className="lb-os-me">
          You are <strong>#{me.rank}</strong> with {me.mergedPRs} merged PRs ({me.xp} XP).
        </p>
      )}

      {error && !data ? (
        <div className="lb-empty"><p>{error}</p></div>
      ) : !data ? (
        <div className="lb-empty"><p>Loading contributions from GitHub…</p></div>
      ) : ranked.length === 0 ? (
        <div className="lb-empty">
          <div className="lb-empty-emoji" aria-hidden="true">🌱</div>
          <h2>No contributions yet</h2>
          <p>
            Be the first name on this board. Pick a &quot;good first issue&quot;, open a
            pull request, and once it&apos;s reviewed and merged you&apos;ll appear here.
          </p>
          <Link to="/open-source#how-to-contribute" className="btn btn-gold">
            Learn how to contribute
          </Link>
        </div>
      ) : (
        <>
          <div className="lb-podium">
            {[podium[1], podium[0], podium[2]].filter(Boolean).map((person) => (
              <a
                key={person.github}
                className={`lb-podium-spot place-${person.rank}`}
                href={`https://github.com/${person.github}`}
                target="_blank"
                rel="noreferrer"
              >
                <span className="lb-medal" aria-hidden="true">{MEDALS[person.rank] || `#${person.rank}`}</span>
                <GithubAvatar person={person} size="lg" />
                <strong className="lb-podium-name">{person.name}</strong>
                <span className="lb-podium-year">@{person.github}</span>
                <div className="lb-podium-metric">
                  <strong>{person.xp} XP</strong>
                  <span>{person.mergedPRs} merged PRs · {person.commits || 0} commits</span>
                </div>
                <div className="lb-podium-block"><span>#{person.rank}</span></div>
              </a>
            ))}
          </div>

          {!compact && (
          <label className="lb-os-search">
            <i className="bi bi-search" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search contributors..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search contributors"
            />
          </label>
          )}

          <ol className="lb-list">
            {filtered.map((person) => (
              <li key={person.github}>
                <a className={`lb-row ${person.isMe ? 'is-me' : ''}`} href={`https://github.com/${person.github}`} target="_blank" rel="noreferrer">
                  <span className="lb-rank">#{person.rank}</span>
                  <GithubAvatar person={person} />
                  <span className="lb-who">
                    <strong>{person.name}</strong>
                    <span>@{person.github}</span>
                  </span>
                  <span className="lb-detail">
                    <span title="Merged pull requests"><i className="bi bi-git" aria-hidden="true" /> {person.mergedPRs}</span>
                    <span title="Commits"><i className="bi bi-code-slash" aria-hidden="true" /> {person.commits || 0}</span>
                    {person.openPRs > 0 && (
                      <span title="Open pull requests"><i className="bi bi-hourglass-split" aria-hidden="true" /> {person.openPRs}</span>
                    )}
                  </span>
                  <span className="lb-metric">
                    <strong>{person.xp} XP</strong>
                    <span>{person.mergedPRs} merged PRs · {person.commits || 0} commits</span>
                  </span>
                </a>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="lb-empty">No contributors match “{search}”.</li>
            )}
          </ol>
        </>
      )}

      {!compact && (
      <div className="lb-os-note">
        <i className="bi bi-shield-check" aria-hidden="true" />
        <p>
          <strong>How XP works:</strong> every merged pull request to the CodeSphere
          repository earns <strong>{data?.xpPerMergedPR ?? 60} XP</strong>, double the biggest
          reward for solving a problem. It counts in your total XP and in the half-year race.
          Open PRs are shown but score once merged. Connect your GitHub account (or add your GitHub URL) on your
          profile so your PRs are linked to you. The board refreshes every 10 minutes.
        </p>
      </div>
      )}
    </div>
  );
}
