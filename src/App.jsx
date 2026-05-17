import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  artistPhotos,
  bingoEditions,
  bingoPrompts,
  bingoSources,
  bookmakerPredictions,
  categories,
  contestFacts,
  entries,
  escPoints,
  finalSources,
  liveStream,
} from "./data.js";

const STORAGE_KEY = "eurovision-night-scorecard-2026";
const DUET_STORAGE_KEY = "eurovision-night-scorecard-2026-duet";
const BINGO_STORAGE_KEY = "eurovision-night-pingo-2026-ukrainian";
const PANEL_LAYOUT_STORAGE_KEY = "eurovision-night-panel-layout";
const WINNER_PREDICTIONS_STORAGE_KEY = "eurovision-night-winner-predictions";
const RANKING_LIMIT_STORAGE_KEY = "eurovision-night-ranking-limit";
const LIVE_RESULTS_STORAGE_KEY = "eurovision-night-live-results";
const BOARD_SIZE = 5;
const FREE_SPACE_INDEX = 12;
const DEFAULT_BINGO_EDITION = "ukrainian";
const EUROVISION_HEART_LOGO =
  "https://www.eurovision.com/static/images/70-heart-sm.ff9bba532601.webp";
const BROADCAST_MILESTONES = [
  {
    key: "voting-stop",
    label: "Voting stops",
    timeLabel: "23:59",
    dateLabel: "16 May",
    iso: "2026-05-16T23:59:00+02:00",
  },
  {
    key: "winner-known",
    label: "Winner expected",
    timeLabel: "00:55",
    dateLabel: "17 May",
    iso: "2026-05-17T00:55:00+02:00",
  },
  {
    key: "stream-end",
    label: "Stream ends",
    timeLabel: "01:01",
    dateLabel: "17 May",
    iso: "2026-05-17T01:01:00+02:00",
  },
];
const PEOPLE = [
  { key: "player1", label: "Player 1", short: "P1" },
  { key: "player2", label: "Player 2", short: "P2" },
];
const PRIMARY_PLAYER_KEY = PEOPLE[0].key;
const SECONDARY_PLAYER_KEY = PEOPLE[1].key;
const LEGACY_PLAYER_KEYS = {
  [PRIMARY_PLAYER_KEY]: "me",
  [SECONDARY_PLAYER_KEY]: ["i", "l", "o", "n", "a"].join(""),
};
const DEFAULT_PANEL_SIZES = {
  running: 0.95,
  detail: 0.72,
  ranking: 1.16,
};
const PANEL_LIMITS = {
  running: [0.52, 1.65],
  detail: [0.48, 1.35],
  ranking: [0.72, 1.9],
};
const SPLIT_PAIRS = {
  runningDetail: ["running", "detail"],
  detailRanking: ["detail", "ranking"],
};
const EMPTY_WINNER_PREDICTIONS = PEOPLE.reduce((acc, person) => {
  acc[person.key] = "";
  return acc;
}, {});

function emptyResultEntry() {
  return {
    jury: 0,
    televote: 0,
  };
}

function buildInitialResults() {
  return entries.reduce((acc, entry) => {
    acc[entry.country] = emptyResultEntry();
    return acc;
  }, {});
}

function emptyScore() {
  return categories.reduce((acc, category) => {
    acc[category.key] = 0;
    return acc;
  }, {});
}

function buildInitialState() {
  return entries.reduce((acc, entry) => {
    acc[entry.country] = {
      scores: emptyScore(),
      notes: "",
      starred: false,
    };
    return acc;
  }, {});
}

function buildInitialScorebook() {
  return PEOPLE.reduce((acc, person) => {
    acc[person.key] = buildInitialState();
    return acc;
  }, {});
}

function scoreTotal(stateForEntry) {
  return categories.reduce(
    (sum, category) => sum + Number(stateForEntry?.scores?.[category.key] || 0),
    0,
  );
}

function scoreAverage(stateForEntry) {
  return Math.round((scoreTotal(stateForEntry) / categories.length) * 10) / 10;
}

function ArtistPhoto({ entry, variant = "row" }) {
  const photo = artistPhotos[entry.country];

  if (!photo) {
    return (
      <span className={`artist-photo ${variant} photo-fallback`} aria-hidden="true">
        {entry.flag}
      </span>
    );
  }

  return (
    <span className={`artist-photo ${variant}`}>
      <img
        src={photo}
        alt={`${entry.artist} portrait`}
        loading={variant === "detail" ? "eager" : "lazy"}
        referrerPolicy="no-referrer"
      />
      <span aria-hidden="true">{entry.flag}</span>
    </span>
  );
}

function mergeEntryState(saved) {
  const initial = buildInitialState();
  return entries.reduce((acc, entry) => {
    const existing = saved?.[entry.country];
    acc[entry.country] = {
      ...initial[entry.country],
      ...existing,
      scores: {
        ...initial[entry.country].scores,
        ...existing?.scores,
      },
    };
    return acc;
  }, {});
}

function mergeSavedScorebook(saved) {
  const initial = buildInitialScorebook();
  const looksLikeDuet = PEOPLE.some((person) => saved?.[person.key]);
  const looksLikeLegacyDuet = PEOPLE.some((person) => saved?.[LEGACY_PLAYER_KEYS[person.key]]);

  if (!looksLikeDuet && !looksLikeLegacyDuet) {
    return {
      ...initial,
      [PRIMARY_PLAYER_KEY]: mergeEntryState(saved),
    };
  }

  return PEOPLE.reduce((acc, person) => {
    acc[person.key] = mergeEntryState(saved?.[person.key] || saved?.[LEGACY_PLAYER_KEYS[person.key]]);
    return acc;
  }, {});
}

function useScoreState() {
  const [scorebook, setScorebook] = useState(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem(DUET_STORAGE_KEY) ||
          localStorage.getItem(STORAGE_KEY) ||
          "null",
      );
      return mergeSavedScorebook(saved);
    } catch {
      return buildInitialScorebook();
    }
  });

  useEffect(() => {
    localStorage.setItem(DUET_STORAGE_KEY, JSON.stringify(scorebook));
  }, [scorebook]);

  return [scorebook, setScorebook];
}

function buildRanking(scoreState) {
  return entries
    .map((entry) => ({
      entry,
      total: scoreTotal(scoreState[entry.country]),
      average: scoreAverage(scoreState[entry.country]),
    }))
    .sort((a, b) => b.total - a.total || a.entry.order - b.entry.order);
}

function buildTotals(scoreState, ranking) {
  const scoredEntries = entries.filter((entry) => scoreTotal(scoreState[entry.country]) > 0);
  const topScore = ranking[0]?.total || 0;
  const average =
    scoredEntries.length === 0
      ? "0.0"
      : (
          scoredEntries.reduce(
            (sum, entry) => sum + scoreAverage(scoreState[entry.country]),
            0,
          ) / scoredEntries.length
        ).toFixed(1);

  return {
    scored: `${scoredEntries.length}/25`,
    average,
    topScore,
  };
}

function buildDuoHeaderTotals(scorebook) {
  const first = buildTotals(
    scorebook[PRIMARY_PLAYER_KEY],
    buildRanking(scorebook[PRIMARY_PLAYER_KEY]),
  );
  const second = buildTotals(
    scorebook[SECONDARY_PLAYER_KEY],
    buildRanking(scorebook[SECONDARY_PLAYER_KEY]),
  );

  return {
    scored: `${first.scored.split("/")[0]}/${second.scored.split("/")[0]}`,
    average: `${first.average}/${second.average}`,
    topScore: `${first.topScore}/${second.topScore}`,
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function sanitizePoints(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return clamp(Math.round(numeric), 0, 999);
}

function resultTotal(resultForEntry) {
  return sanitizePoints(resultForEntry?.jury) + sanitizePoints(resultForEntry?.televote);
}

function buildResultRows(results) {
  return entries.map((entry) => ({
    entry,
    jury: sanitizePoints(results[entry.country]?.jury),
    televote: sanitizePoints(results[entry.country]?.televote),
    total: resultTotal(results[entry.country]),
  }));
}

function buildResultRanking(results) {
  return buildResultRows(results).sort((a, b) => b.total - a.total || a.entry.order - b.entry.order);
}

function buildRankLookup(ranking) {
  return ranking.reduce((acc, item, index) => {
    acc[item.entry.country] = {
      rank: index + 1,
      total: item.total,
      average: item.average,
    };
    return acc;
  }, {});
}

function formatRankGap(personalRank, officialRank) {
  if (!personalRank || !officialRank) return "not scored";
  const gap = personalRank - officialRank;
  if (gap === 0) return "same";
  return gap > 0 ? `${gap} lower` : `${Math.abs(gap)} higher`;
}

function sanitizePanelSizes(value) {
  return Object.entries(DEFAULT_PANEL_SIZES).reduce((acc, [key, fallback]) => {
    const [min, max] = PANEL_LIMITS[key];
    const nextValue = Number(value?.[key]);
    acc[key] = Number.isFinite(nextValue) ? clamp(nextValue, min, max) : fallback;
    return acc;
  }, {});
}

function resizePanelPair(sizes, split, delta) {
  const [leftKey, rightKey] = SPLIT_PAIRS[split];
  const [leftMin, leftMax] = PANEL_LIMITS[leftKey];
  const [rightMin] = PANEL_LIMITS[rightKey];
  const pairTotal = sizes[leftKey] + sizes[rightKey];
  const nextLeft = clamp(
    sizes[leftKey] + delta,
    leftMin,
    Math.min(leftMax, pairTotal - rightMin),
  );

  return {
    ...sizes,
    [leftKey]: nextLeft,
    [rightKey]: pairTotal - nextLeft,
  };
}

function splitterValue(sizes, split) {
  const [leftKey, rightKey] = SPLIT_PAIRS[split];
  return Math.round((sizes[leftKey] / (sizes[leftKey] + sizes[rightKey])) * 100);
}

function formatCountdown(ms) {
  if (ms <= 0) return "done";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function usePanelLayout() {
  const [panelSizes, setPanelSizes] = useState(() => {
    try {
      return sanitizePanelSizes(
        JSON.parse(localStorage.getItem(PANEL_LAYOUT_STORAGE_KEY) || "null"),
      );
    } catch {
      return DEFAULT_PANEL_SIZES;
    }
  });

  useEffect(() => {
    localStorage.setItem(PANEL_LAYOUT_STORAGE_KEY, JSON.stringify(panelSizes));
  }, [panelSizes]);

  return [panelSizes, setPanelSizes];
}

function useWinnerPredictions() {
  const [winnerPredictions, setWinnerPredictions] = useState(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem(WINNER_PREDICTIONS_STORAGE_KEY) || "null",
      );
      const validCountries = new Set(entries.map((entry) => entry.country));
      return PEOPLE.reduce((acc, person) => {
        const savedCountry = saved?.[person.key] || saved?.[LEGACY_PLAYER_KEYS[person.key]];
        acc[person.key] = validCountries.has(savedCountry) ? savedCountry : "";
        return acc;
      }, { ...EMPTY_WINNER_PREDICTIONS });
    } catch {
      return EMPTY_WINNER_PREDICTIONS;
    }
  });

  useEffect(() => {
    localStorage.setItem(
      WINNER_PREDICTIONS_STORAGE_KEY,
      JSON.stringify(winnerPredictions),
    );
  }, [winnerPredictions]);

  return [winnerPredictions, setWinnerPredictions];
}

function useLiveResults() {
  const [liveResults, setLiveResults] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LIVE_RESULTS_STORAGE_KEY) || "null");
      const initial = buildInitialResults();
      return entries.reduce((acc, entry) => {
        acc[entry.country] = {
          ...initial[entry.country],
          ...saved?.[entry.country],
          jury: sanitizePoints(saved?.[entry.country]?.jury),
          televote: sanitizePoints(saved?.[entry.country]?.televote),
        };
        return acc;
      }, {});
    } catch {
      return buildInitialResults();
    }
  });

  useEffect(() => {
    localStorage.setItem(LIVE_RESULTS_STORAGE_KEY, JSON.stringify(liveResults));
  }, [liveResults]);

  return [liveResults, setLiveResults];
}

function useRankingLimit() {
  const [rankingLimit, setRankingLimit] = useState(() => {
    try {
      return localStorage.getItem(RANKING_LIMIT_STORAGE_KEY) === "25" ? 25 : 10;
    } catch {
      return 10;
    }
  });

  useEffect(() => {
    localStorage.setItem(RANKING_LIMIT_STORAGE_KEY, String(rankingLimit));
  }, [rankingLimit]);

  return [rankingLimit, setRankingLimit];
}

function shufflePrompts(source) {
  const copy = [...source];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function createBingoBoard(edition = DEFAULT_BINGO_EDITION) {
  const source = bingoEditions[edition]?.prompts || bingoPrompts;
  const shuffled = shufflePrompts(source).slice(0, BOARD_SIZE * BOARD_SIZE - 1);
  shuffled.splice(FREE_SPACE_INDEX, 0, "Вільна клітинка");
  return shuffled;
}

function useBingoState() {
  const [bingoState, setBingoState] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(BINGO_STORAGE_KEY) || "null");
      if (Array.isArray(saved?.board) && saved.board.length === BOARD_SIZE * BOARD_SIZE) {
        return {
          edition: bingoEditions[saved.edition] ? saved.edition : DEFAULT_BINGO_EDITION,
          board: saved.board,
          marked: {
            [FREE_SPACE_INDEX]: true,
            ...saved.marked,
          },
        };
      }
    } catch {
      // Fall through to a fresh board.
    }
    return {
      edition: DEFAULT_BINGO_EDITION,
      board: createBingoBoard(DEFAULT_BINGO_EDITION),
      marked: { [FREE_SPACE_INDEX]: true },
    };
  });

  useEffect(() => {
    localStorage.setItem(BINGO_STORAGE_KEY, JSON.stringify(bingoState));
  }, [bingoState]);

  return [bingoState, setBingoState];
}

function completedBingoLines(marked) {
  const rows = Array.from({ length: BOARD_SIZE }, (_, row) =>
    Array.from({ length: BOARD_SIZE }, (_, col) => row * BOARD_SIZE + col),
  );
  const columns = Array.from({ length: BOARD_SIZE }, (_, col) =>
    Array.from({ length: BOARD_SIZE }, (_, row) => row * BOARD_SIZE + col),
  );
  const diagonals = [
    Array.from({ length: BOARD_SIZE }, (_, index) => index * BOARD_SIZE + index),
    Array.from(
      { length: BOARD_SIZE },
      (_, index) => index * BOARD_SIZE + (BOARD_SIZE - 1 - index),
    ),
  ];
  return [...rows, ...columns, ...diagonals].filter((line) =>
    line.every((index) => Boolean(marked[index])),
  );
}

function CountdownStrip() {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const nextMilestone =
    BROADCAST_MILESTONES.find((milestone) => new Date(milestone.iso).getTime() > now) ||
    BROADCAST_MILESTONES[BROADCAST_MILESTONES.length - 1];

  return (
    <section className="countdown-strip" aria-label="Eurovision broadcast countdown">
      <div className="countdown-intro">
        <span>Belgium time · CEST</span>
        <strong>Next: {nextMilestone.label}</strong>
        <em>Live schedule can drift by a few minutes.</em>
      </div>
      <div className="countdown-cards">
        {BROADCAST_MILESTONES.map((milestone) => {
          const remaining = new Date(milestone.iso).getTime() - now;
          return (
            <article
              key={milestone.key}
              className={`countdown-card ${remaining <= 0 ? "done" : ""}`}
            >
              <span>{milestone.label}</span>
              <strong>{formatCountdown(remaining)}</strong>
              <em>
                {milestone.dateLabel} · {milestone.timeLabel}
              </em>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Header({
  totals,
  activeView,
  setActiveView,
  onReset,
  onExport,
}) {
  return (
    <header className="app-header">
      <div className="brand-lockup" aria-label="Eurovision Night Scorecard">
        <span className="brand-mark">
          <img src={EUROVISION_HEART_LOGO} alt="Eurovision heart logo" />
        </span>
        <div>
          <h1>Eurovision Night Scorecard</h1>
          <p>16 May 2026 • Grand Final • Vienna</p>
        </div>
      </div>
      <nav className="view-tabs" aria-label="App mode">
        {[
          ["scorecard", "Scorecard"],
          ["stream", "Stream"],
          ["results", "Results"],
          ["compare", "Compare"],
          ["pingo", "Pingo"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={activeView === value ? "active" : ""}
            aria-pressed={activeView === value}
            onClick={() => setActiveView(value)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="show-stats" aria-label="Scoring progress">
        <div>
          <strong>{totals.scored}</strong>
          <span>scored</span>
        </div>
        <div>
          <strong>{totals.average}</strong>
          <span>avg</span>
        </div>
        <div>
          <strong>{totals.topScore}</strong>
          <span>best</span>
        </div>
      </div>
      <div className="header-actions">
        <button type="button" className="ghost-button" onClick={onExport}>
          Export CSV
        </button>
        <button type="button" className="danger-button" onClick={onReset}>
          Reset
        </button>
      </div>
    </header>
  );
}

function Toolbar({ query, setQuery, filter, setFilter }) {
  return (
    <section className="toolbar" aria-label="Scorecard filters">
      <label className="search-field">
        <span>Two-player scorecard</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="country, artist, song..."
        />
      </label>
      <div className="segmented-control" aria-label="Filter entries">
        {["All", "Unscored", "Starred"].map((item) => (
          <button
            key={item}
            type="button"
            className={filter === item ? "active" : ""}
            onClick={() => setFilter(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="source-strip">
        <a href={finalSources.runningOrder} target="_blank" rel="noreferrer">
          Running order
        </a>
        <a href={finalSources.participants} target="_blank" rel="noreferrer">
          Artist research
        </a>
      </div>
    </section>
  );
}

function EntryRow({ entry, personStates, selected, onSelect, onStar }) {
  const firstPerson = PEOPLE[0];
  const secondPerson = PEOPLE[1];
  const firstState = personStates[firstPerson.key];
  const secondState = personStates[secondPerson.key];
  const firstTotal = scoreTotal(firstState);
  const secondTotal = scoreTotal(secondState);
  const firstAverage = scoreAverage(firstState);
  const secondAverage = scoreAverage(secondState);
  const isStarred = PEOPLE.some((person) => personStates[person.key]?.starred);

  return (
    <button
      type="button"
      className={`entry-row ${selected ? "selected" : ""}`}
      onClick={onSelect}
    >
      <span className="run-order">{String(entry.order).padStart(2, "0")}</span>
      <ArtistPhoto entry={entry} />
      <span className="entry-copy">
        <strong>{entry.country}</strong>
        <span>{entry.artist}</span>
        <em>{entry.song}</em>
      </span>
      <span className={`status-chip ${entry.status.toLowerCase().replace(" ", "-")}`}>
        {entry.status}
      </span>
      <span className="duet-row-scores" aria-label={`${entry.country} duet scores`}>
        <span className={firstTotal > 0 ? "scored" : ""}>
          <em>{firstPerson.short}</em>
          <strong>{firstTotal > 0 ? firstAverage.toFixed(1) : "–"}</strong>
        </span>
        <span className={secondTotal > 0 ? "scored" : ""}>
          <em>{secondPerson.short}</em>
          <strong>{secondTotal > 0 ? secondAverage.toFixed(1) : "–"}</strong>
        </span>
      </span>
      <span
        role="button"
        tabIndex={0}
        className={`star-toggle ${isStarred ? "active" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          onStar();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            onStar();
          }
        }}
        aria-label={`${firstState.starred ? "Unstar" : "Star"} ${entry.country}`}
      >
        ★
      </span>
    </button>
  );
}

function RunningOrder({
  visibleEntries,
  scorebook,
  selectedCountry,
  setSelectedCountry,
  setScorebook,
}) {
  return (
    <section className="running-panel" aria-label="Grand Final running order">
      <div className="section-heading">
        <div>
          <h2>Running Order</h2>
          <p>Select a country and score live.</p>
        </div>
        <span>{visibleEntries.length}/25</span>
      </div>
      <div className="entry-list">
        {visibleEntries.map((entry) => (
          <EntryRow
            key={entry.country}
            entry={entry}
            personStates={PEOPLE.reduce((acc, person) => {
              acc[person.key] = scorebook[person.key][entry.country];
              return acc;
            }, {})}
            selected={selectedCountry === entry.country}
            onSelect={() => setSelectedCountry(entry.country)}
            onStar={() =>
              setScorebook((current) => ({
                ...current,
                [PRIMARY_PLAYER_KEY]: {
                  ...current[PRIMARY_PLAYER_KEY],
                  [entry.country]: {
                    ...current[PRIMARY_PLAYER_KEY][entry.country],
                    starred: !current[PRIMARY_PLAYER_KEY][entry.country].starred,
                  },
                },
              }))
            }
          />
        ))}
      </div>
    </section>
  );
}

function PanelSplitter({
  split,
  label,
  value,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onKeyDown,
  onReset,
}) {
  return (
    <div
      className="panel-splitter"
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={20}
      aria-valuemax={80}
      aria-valuenow={value}
      data-split={split}
      title="Drag to resize. Double-click to reset."
      onPointerDown={(event) => onPointerDown(split, event)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={(event) => onKeyDown(split, event)}
      onDoubleClick={onReset}
    >
      <span aria-hidden="true" />
    </div>
  );
}

function ScoreSlider({ category, value, onChange }) {
  return (
    <label className="score-slider">
      <span>
        {category.label}
        <strong>{value}</strong>
      </span>
      <input
        type="range"
        min="0"
        max="12"
        step="1"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function QuickScoreButtons({ onApply }) {
  return (
    <div className="quick-score" aria-label="Quick score">
      {[0, 4, 6, 8, 10, 12].map((score) => (
        <button key={score} type="button" onClick={() => onApply(score)}>
          {score}
        </button>
      ))}
    </div>
  );
}

function PersonScoreCard({ person, entry, stateForEntry, setScorebook }) {
  const total = scoreTotal(stateForEntry);
  const average = scoreAverage(stateForEntry);

  function updateScore(categoryKey, value) {
    setScorebook((current) => ({
      ...current,
      [person.key]: {
        ...current[person.key],
        [entry.country]: {
          ...current[person.key][entry.country],
          scores: {
            ...current[person.key][entry.country].scores,
            [categoryKey]: value,
          },
        },
      },
    }));
  }

  function applyQuickScore(value) {
    setScorebook((current) => ({
      ...current,
      [person.key]: {
        ...current[person.key],
        [entry.country]: {
          ...current[person.key][entry.country],
          scores: categories.reduce((acc, category) => {
            acc[category.key] = value;
            return acc;
          }, {}),
        },
      },
    }));
  }

  return (
    <div className="score-card person-score-card">
      <div className="mini-heading">
        <span>{person.label}</span>
        <span>{total} pts · {average.toFixed(1)} avg</span>
      </div>
      <QuickScoreButtons onApply={applyQuickScore} />
      <div className="sliders">
        {categories.map((category) => (
          <ScoreSlider
            key={category.key}
            category={category}
            value={Number(stateForEntry.scores[category.key] || 0)}
            onChange={(value) => updateScore(category.key, value)}
          />
        ))}
      </div>
      <label className="notes-field compact-note">
        <span>{person.label}'s note</span>
        <textarea
          value={stateForEntry.notes}
          onChange={(event) =>
            setScorebook((current) => ({
              ...current,
              [person.key]: {
                ...current[person.key],
                [entry.country]: {
                  ...current[person.key][entry.country],
                  notes: event.target.value,
                },
              },
            }))
          }
          placeholder="staging, vocal, dinner-table verdict..."
        />
      </label>
    </div>
  );
}

function FactsDrawer() {
  return (
    <details className="facts-drawer">
      <summary>
        <span>Tonight facts</span>
        <em>70th contest · Vienna · voting notes</em>
      </summary>
      <div className="facts-grid">
        {contestFacts.map((fact) => (
          <a key={`${fact.kicker}-${fact.value}`} href={fact.source} target="_blank" rel="noreferrer">
            <span>{fact.kicker}</span>
            <strong>{fact.value}</strong>
            <em>{fact.detail}</em>
          </a>
        ))}
      </div>
    </details>
  );
}

function DetailPanel({ entry, scorebook, setScorebook }) {
  const firstTotal = scoreTotal(scorebook[PRIMARY_PLAYER_KEY][entry.country]);
  const secondTotal = scoreTotal(scorebook[SECONDARY_PLAYER_KEY][entry.country]);

  return (
    <aside className="detail-panel" aria-label={`${entry.country} scoring details`}>
      <div className="detail-hero">
        <ArtistPhoto entry={entry} variant="detail" />
        <div>
          <p>Song {entry.order} • {entry.status}</p>
          <h2>{entry.country}</h2>
          <strong>{entry.song}</strong>
          <span>{entry.artist}</span>
        </div>
        <div className="score-badge duet-badge">
          <span>{firstTotal}</span>
          <em>{PEOPLE[0].short}</em>
          <span>{secondTotal}</span>
          <em>{PEOPLE[1].short}</em>
        </div>
      </div>

      <div className="duet-score-grid">
        {PEOPLE.map((person) => (
          <PersonScoreCard
            key={person.key}
            person={person}
            entry={entry}
            stateForEntry={scorebook[person.key][entry.country]}
            setScorebook={setScorebook}
          />
        ))}
      </div>

      <div className="research-card">
        <div className="mini-heading">
          <span>Research note</span>
          <a href={entry.source} target="_blank" rel="noreferrer">
            official page
          </a>
        </div>
        <p>{entry.research}</p>
      </div>

      <FactsDrawer />

    </aside>
  );
}

function RankingBoard({
  ranking,
  title = "Your Top 10",
  subtitle = "ESC points from your category scores",
  limit = 10,
}) {
  return (
    <section className="ranking-panel" aria-label="Your Eurovision ranking">
      <div className="section-heading compact">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
      </div>
      <ol className="ranking-list">
        {ranking.slice(0, limit).map(({ entry, total, average }, index) => (
          <li key={entry.country} className={total === 0 ? "empty-rank" : ""}>
            <span className="rank-medal">{index + 1}</span>
            <ArtistPhoto entry={entry} variant="rank" />
            <span className="rank-country">
              <strong>
                {entry.country}
              </strong>
              <em>{entry.song}</em>
            </span>
            <span className="rank-score">
              <strong>{total > 0 ? escPoints[index] : "–"}</strong>
              <em>{total > 0 ? `${average.toFixed(1)}` : "not scored"}</em>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function RankingLimitSwitch({ rankingLimit, setRankingLimit }) {
  return (
    <div className="ranking-limit-switch" aria-label="Ranking list length">
      {[10, 25].map((limit) => (
        <button
          key={limit}
          type="button"
          className={rankingLimit === limit ? "active" : ""}
          aria-pressed={rankingLimit === limit}
          onClick={() => setRankingLimit(limit)}
        >
          Top {limit}
        </button>
      ))}
    </div>
  );
}

function PredictionPanel({ winnerPredictions, setWinnerPredictions }) {
  return (
    <section className="prediction-panel" aria-label="Bookmaker and personal winner predictions">
      <div className="prediction-header">
        <div>
          <h2>Winner Predictions</h2>
          <p>Bookmakers vs your pre-result picks</p>
        </div>
        <a href={bookmakerPredictions.source} target="_blank" rel="noreferrer">
          odds source
        </a>
      </div>

      <div className="prediction-grid">
        <div className="bookmaker-list" aria-label="Bookmaker winner favourites">
          <div className="mini-heading">
            <span>Bookmakers</span>
            <span>{bookmakerPredictions.updatedLabel}</span>
          </div>
          {bookmakerPredictions.items.map((item, index) => (
            <div className="bookmaker-row" key={item.country}>
              <b>{index + 1}</b>
              <span>
                <strong>{item.country}</strong>
                <em>{item.song}</em>
              </span>
              <mark>{item.chance}</mark>
            </div>
          ))}
        </div>

        <div className="winner-picks" aria-label="Personal winner predictions">
          {PEOPLE.map((person) => (
            <label key={person.key} className="winner-pick">
              <span>{person.label}'s winner</span>
              <select
                value={winnerPredictions[person.key]}
                onChange={(event) =>
                  setWinnerPredictions((current) => ({
                    ...current,
                    [person.key]: event.target.value,
                  }))
                }
              >
                <option value="">Pick later</option>
                {entries.map((entry) => (
                  <option key={entry.country} value={entry.country}>
                    {entry.country} - {entry.song}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}

function OfficialComparisonPanel({ liveResults, scorebook, limit = 25 }) {
  const officialRanking = useMemo(() => buildResultRanking(liveResults), [liveResults]);
  const officialRows = officialRanking.filter((row) => row.total > 0);
  const personRankings = useMemo(
    () =>
      PEOPLE.reduce((acc, person) => {
        acc[person.key] = buildRanking(scorebook[person.key]);
        return acc;
      }, {}),
    [scorebook],
  );
  const rankLookups = useMemo(
    () =>
      PEOPLE.reduce((acc, person) => {
        acc[person.key] = buildRankLookup(personRankings[person.key]);
        return acc;
      }, {}),
    [personRankings],
  );
  const scoredCountries = new Set(officialRows.map((row) => row.entry.country));
  const topOfficialCountries = new Set(
    officialRows.slice(0, 10).map((row) => row.entry.country),
  );
  const overlap = PEOPLE.map((person) => ({
    ...person,
    count: personRankings[person.key]
      .slice(0, 10)
      .filter((item) => topOfficialCountries.has(item.entry.country)).length,
  }));
  const displayRows = (officialRows.length ? officialRanking : buildResultRows(liveResults)).slice(
    0,
    limit,
  );

  return (
    <section className="official-compare-panel" aria-label="Official results compared with personal rankings">
      <div className="section-heading compact">
        <div>
          <h2>Official vs Us</h2>
          <p>
            {officialRows.length
              ? "Official rank compared against both personal rankings"
              : "Enter jury/public vote points in Results to activate this comparison"}
          </p>
        </div>
        <span>{scoredCountries.size}/25 live</span>
      </div>

      <div className="official-overlap-strip">
        {overlap.map((person) => (
          <div key={person.key}>
            <span>{person.label} top 10 match</span>
            <strong>{person.count}/10</strong>
          </div>
        ))}
      </div>

      <div className="official-compare-list">
        {displayRows.map(({ entry, jury, televote, total }, index) => {
          const officialRank = total > 0 ? index + 1 : null;
          return (
            <div
              key={entry.country}
              className={`official-compare-row ${total === 0 ? "empty-rank" : ""}`}
            >
              <span className="rank-medal">{officialRank || index + 1}</span>
              <ArtistPhoto entry={entry} variant="rank" />
              <span className="rank-country">
                <strong>{entry.country}</strong>
                <em>{entry.song}</em>
              </span>
              <span className="official-points">
                <strong>{total || "–"}</strong>
                <em>{total > 0 ? `J ${jury} · P ${televote}` : "waiting"}</em>
              </span>
              {PEOPLE.map((person) => {
                const personal = rankLookups[person.key][entry.country];
                return (
                  <span key={person.key} className="personal-rank-cell">
                    <em>{person.label}</em>
                    <strong>{personal?.rank ? `#${personal.rank}` : "–"}</strong>
                    <small>{formatRankGap(personal?.rank, officialRank)}</small>
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ComparePage({ scorebook, liveResults, rankingLimit, setRankingLimit }) {
  const rankings = PEOPLE.reduce((acc, person) => {
    acc[person.key] = buildRanking(scorebook[person.key]);
    return acc;
  }, {});

  const topCountries = PEOPLE.reduce((acc, person) => {
    acc[person.key] = new Set(
      rankings[person.key]
        .filter((item) => item.total > 0)
        .slice(0, rankingLimit)
        .map((item) => item.entry.country),
    );
    return acc;
  }, {});

  const sharedTop = [...topCountries[PRIMARY_PLAYER_KEY]].filter((country) =>
    topCountries[SECONDARY_PLAYER_KEY].has(country),
  );
  const biggestGaps = entries
    .map((entry) => {
      const firstTotal = scoreTotal(scorebook[PRIMARY_PLAYER_KEY][entry.country]);
      const secondTotal = scoreTotal(scorebook[SECONDARY_PLAYER_KEY][entry.country]);
      return {
        entry,
        firstTotal,
        secondTotal,
        gap: Math.abs(firstTotal - secondTotal),
      };
    })
    .filter((item) => item.firstTotal > 0 || item.secondTotal > 0)
    .sort((a, b) => b.gap - a.gap || a.entry.order - b.entry.order)
    .slice(0, 5);

  return (
    <section className="compare-page" aria-label="Two-player score comparison">
      <div className="compare-summary">
        <div>
          <span>Shared Top {rankingLimit}</span>
          <strong>{sharedTop.length}</strong>
          <em>{sharedTop.length ? sharedTop.join(", ") : "No overlap yet"}</em>
        </div>
        <div>
          <span>Biggest Difference</span>
          <strong>{biggestGaps[0]?.gap || 0}</strong>
          <em>{biggestGaps[0]?.entry.country || "Start scoring"}</em>
        </div>
      </div>

      <OfficialComparisonPanel
        liveResults={liveResults}
        scorebook={scorebook}
        limit={rankingLimit}
      />

      <RankingLimitSwitch
        rankingLimit={rankingLimit}
        setRankingLimit={setRankingLimit}
      />

      <div className="compare-grid">
        {PEOPLE.map((person) => (
          <RankingBoard
            key={person.key}
            ranking={rankings[person.key]}
            title={`${person.label}'s Top ${rankingLimit}`}
            subtitle="Live personal ranking"
            limit={rankingLimit}
          />
        ))}
      </div>

      <section className="compare-panel">
        <div className="section-heading compact">
          <div>
            <h2>Where You Disagree</h2>
            <p>Largest score gaps between players</p>
          </div>
        </div>
        <div className="compare-rows">
          {biggestGaps.map(({ entry, firstTotal, secondTotal, gap }) => (
            <div
              className={`compare-row top-10 ${
                gap <= 4 ? "shared" : "different"
              }`}
              key={entry.country}
            >
              <ArtistPhoto entry={entry} variant="rank" />
              <span>
                <strong>{entry.country}</strong>
                <em>{entry.song}</em>
              </span>
              <b>{firstTotal}</b>
              <i>vs</i>
              <b>{secondTotal}</b>
              <mark>{gap}</mark>
            </div>
          ))}
        </div>
      </section>
    </section>
  );
}

function PingoPage({ bingoState, setBingoState }) {
  const lines = useMemo(
    () => completedBingoLines(bingoState.marked),
    [bingoState.marked],
  );
  const completedIndexes = useMemo(
    () => new Set(lines.flat()),
    [lines],
  );
  const markedCount = Object.values(bingoState.marked).filter(Boolean).length;
  const progress = Math.round((markedCount / (BOARD_SIZE * BOARD_SIZE)) * 100);

  function toggleTile(index) {
    if (index === FREE_SPACE_INDEX) return;
    setBingoState((current) => ({
      ...current,
      marked: {
        ...current.marked,
        [index]: !current.marked[index],
      },
    }));
  }

  function resetMarks() {
    setBingoState((current) => ({
      ...current,
      marked: { [FREE_SPACE_INDEX]: true },
    }));
  }

  function switchEdition(edition) {
    setBingoState({
      edition,
      board: createBingoBoard(edition),
      marked: { [FREE_SPACE_INDEX]: true },
    });
  }

  function newBoard() {
    setBingoState({
      edition: bingoState.edition,
      board: createBingoBoard(bingoState.edition),
      marked: { [FREE_SPACE_INDEX]: true },
    });
  }

  async function shareBoard() {
    const markedTiles = bingoState.board
      .filter((_, index) => bingoState.marked[index])
      .map((tile) => `• ${tile}`)
      .join("\n");
    const text = `Євробачення Pingo: ${markedCount}/25 закрито, ліній: ${lines.length}\n${markedTiles}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt("Скопіюй результат Pingo", text);
    }
  }

  return (
    <section className="pingo-page" aria-label="Українська Pingo-картка Євробачення">
      <div className="pingo-stage">
        <div className="pingo-header">
          <div>
            <h2>Євробачення Pingo</h2>
            <p>Тисни клітинку, коли момент стається наживо. Рядок, колонка або діагональ — перемога.</p>
          </div>
          <div className="pingo-actions">
            <button type="button" className="ghost-button" onClick={shareBoard}>
              Скопіювати
            </button>
            <button type="button" className="ghost-button" onClick={resetMarks}>
              Очистити
            </button>
            <button type="button" className="danger-button" onClick={newBoard}>
              Нова картка
            </button>
          </div>
        </div>

        <div className="edition-switch" aria-label="Версія Pingo">
          {Object.entries(bingoEditions).map(([key, edition]) => (
            <button
              key={key}
              type="button"
              className={bingoState.edition === key ? "active" : ""}
              onClick={() => switchEdition(key)}
            >
              <span>{edition.label}</span>
              <em>{edition.description}</em>
            </button>
          ))}
        </div>

        <div className="pingo-meter" aria-label={`${progress}% закрито`}>
          <span style={{ width: `${progress}%` }} />
        </div>

        <div className="pingo-board">
          {bingoState.board.map((prompt, index) => {
            const marked = Boolean(bingoState.marked[index]);
            const complete = completedIndexes.has(index);
            return (
              <button
                key={`${prompt}-${index}`}
                type="button"
                className={`pingo-tile ${marked ? "marked" : ""} ${
                  complete ? "complete-line" : ""
                } ${index === FREE_SPACE_INDEX ? "free-space" : ""}`}
                onClick={() => toggleTile(index)}
              >
                <span>{index === FREE_SPACE_INDEX ? "★" : String(index + 1).padStart(2, "0")}</span>
                <strong>{prompt}</strong>
              </button>
            );
          })}
        </div>
      </div>

      <aside className="pingo-side">
        <div className="pingo-score">
          <span>{markedCount}/25</span>
          <strong>{lines.length ? `${lines.length} PINGO` : "Лінії ще немає"}</strong>
          <em>{progress}% закрито</em>
        </div>
        <div className="party-rules">
          <h3>Правила</h3>
          <p>Закривай кожен момент, який бачиш у прямому ефірі. Перша лінія дає право хвалитися. Повна картка означає, що вечір досягнув піку Євробачення.</p>
        </div>
        <div className="inspo-links">
          <h3>Джерела настрою</h3>
          <p>Зібрано з watch-party bingo та українських Threads/X-реакцій: жарти про Дію, стрес Нацвідбору, нерви за LELÉKA і меми за 30 секунд.</p>
          {bingoSources.map((source) => (
            <a key={source.url} href={source.url} target="_blank" rel="noreferrer">
              {source.label}
            </a>
          ))}
        </div>
      </aside>
    </section>
  );
}

function ResultsPage({ liveResults, setLiveResults, scorebook }) {
  const resultRows = useMemo(() => buildResultRows(liveResults), [liveResults]);
  const resultRanking = useMemo(() => buildResultRanking(liveResults), [liveResults]);
  const leader = resultRanking.find((row) => row.total > 0);
  const juryEntered = resultRows.filter((row) => row.jury > 0).length;
  const televoteEntered = resultRows.filter((row) => row.televote > 0).length;
  const scoredEntries = resultRows.filter((row) => row.total > 0).length;
  const personalLeaders = PEOPLE.map((person) => {
    const personalTop = buildRanking(scorebook[person.key]).find((item) => item.total > 0);
    const officialIndex = personalTop
      ? resultRanking.findIndex((row) => row.entry.country === personalTop.entry.country)
      : -1;

    return {
      person,
      country: personalTop?.entry.country || "No pick yet",
      officialRank: officialIndex >= 0 ? officialIndex + 1 : null,
      officialTotal: officialIndex >= 0 ? resultRanking[officialIndex].total : 0,
    };
  });

  function updatePoints(country, key, value) {
    setLiveResults((current) => ({
      ...current,
      [country]: {
        ...current[country],
        [key]: sanitizePoints(value),
      },
    }));
  }

  function clearResults() {
    if (window.confirm("Clear the live jury and televote results?")) {
      setLiveResults(buildInitialResults());
    }
  }

  return (
    <section className="results-page" aria-label="Live Eurovision results desk">
      <div className="results-header-card">
        <div>
          <h2>Live Results Desk</h2>
          <p>Track jury and public vote points while the official scoreboard is updating.</p>
        </div>
        <div className="results-actions">
          <a href={finalSources.results} target="_blank" rel="noreferrer">
            Official scoreboard
          </a>
          <button type="button" className="danger-button" onClick={clearResults}>
            Clear results
          </button>
        </div>
      </div>

      <div className="results-summary">
        <div>
          <span>Leader</span>
          <strong>{leader?.entry.country || "Waiting"}</strong>
          <em>{leader ? `${leader.total} pts` : "No results entered"}</em>
        </div>
        <div>
          <span>Jury entered</span>
          <strong>{juryEntered}/25</strong>
          <em>Manual live input</em>
        </div>
        <div>
          <span>Televote entered</span>
          <strong>{televoteEntered}/25</strong>
          <em>Public vote totals</em>
        </div>
        <div>
          <span>Scoreboard</span>
          <strong>{scoredEntries}/25</strong>
          <em>Countries with points</em>
        </div>
      </div>

      <OfficialComparisonPanel
        liveResults={liveResults}
        scorebook={scorebook}
      />

      <div className="results-layout">
        <section className="results-entry-panel" aria-label="Enter official jury and televote points">
          <div className="section-heading compact">
            <div>
              <h2>Jury + Public Votes</h2>
              <p>Use the official board beside the stream, then type the points here.</p>
            </div>
          </div>
          <div className="results-entry-list">
            {entries.map((entry) => {
              const result = liveResults[entry.country] || emptyResultEntry();
              const jury = sanitizePoints(result.jury);
              const televote = sanitizePoints(result.televote);
              return (
                <div key={entry.country} className="result-entry-row">
                  <span className="run-order">{String(entry.order).padStart(2, "0")}</span>
                  <ArtistPhoto entry={entry} />
                  <span className="entry-copy">
                    <strong>{entry.country}</strong>
                    <span>{entry.artist}</span>
                    <em>{entry.song}</em>
                  </span>
                  <span className="result-inputs">
                    <span>
                      <em>Jury</em>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="999"
                        value={jury || ""}
                        onChange={(event) =>
                          updatePoints(entry.country, "jury", event.target.value)
                        }
                        aria-label={`${entry.country} jury points`}
                      />
                    </span>
                    <span>
                      <em>Public</em>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="999"
                        value={televote || ""}
                        onChange={(event) =>
                          updatePoints(entry.country, "televote", event.target.value)
                        }
                        aria-label={`${entry.country} public vote points`}
                      />
                    </span>
                  </span>
                  <b>{jury + televote}</b>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="results-side">
          <section className="results-ranking-panel" aria-label="Live official ranking">
            <div className="section-heading compact">
              <div>
                <h2>Official Ranking</h2>
                <p>Sorted by jury + public vote totals</p>
              </div>
            </div>
            <ol className="result-ranking-list">
              {resultRanking.map(({ entry, jury, televote, total }, index) => (
                <li key={entry.country} className={total === 0 ? "empty-rank" : ""}>
                  <span className="rank-medal">{index + 1}</span>
                  <ArtistPhoto entry={entry} variant="rank" />
                  <span className="rank-country">
                    <strong>{entry.country}</strong>
                    <em>{entry.song}</em>
                  </span>
                  <span className="result-split">
                    <em>J {jury}</em>
                    <em>P {televote}</em>
                  </span>
                  <strong>{total || "–"}</strong>
                </li>
              ))}
            </ol>
          </section>

          <section className="results-ranking-panel compact-match" aria-label="Personal top compared to official ranking">
            <div className="section-heading compact">
              <div>
                <h2>Your Picks vs Results</h2>
                <p>Where your current winner sits officially</p>
              </div>
            </div>
            <div className="personal-result-match">
              {personalLeaders.map(({ person, country, officialRank, officialTotal }) => (
                <div key={person.key}>
                  <span>{person.label}</span>
                  <strong>{country}</strong>
                  <em>
                    {officialRank ? `official #${officialRank} · ${officialTotal} pts` : "not in live results yet"}
                  </em>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}

function StreamPage() {
  const [theaterMode, setTheaterMode] = useState(false);
  const streamStageRef = useRef(null);

  useEffect(() => {
    function syncFullscreenState() {
      if (!document.fullscreenElement) {
        setTheaterMode(false);
      }
    }

    document.addEventListener("fullscreenchange", syncFullscreenState);
    return () => document.removeEventListener("fullscreenchange", syncFullscreenState);
  }, []);

  async function enterFullscreen() {
    setTheaterMode(true);
    try {
      await streamStageRef.current?.requestFullscreen?.();
    } catch {
      // Keep CSS theatre mode active when the browser blocks the Fullscreen API.
    }
  }

  async function exitFullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    }
    setTheaterMode(false);
  }

  return (
    <section className="stream-page" aria-label="Eurovision live stream">
      <div
        className={`stream-stage ${theaterMode ? "theater-mode" : ""}`}
        ref={streamStageRef}
      >
        <div className="stream-header">
          <div>
            <h2>Live Stream</h2>
            <p>Official Ukrainian broadcast from Eurovision.ua / Suspilne.</p>
          </div>
          <div className="stream-actions">
            {theaterMode ? (
              <button type="button" className="ghost-button" onClick={exitFullscreen}>
                Exit fullscreen
              </button>
            ) : (
              <button type="button" className="ghost-button" onClick={enterFullscreen}>
                Fullscreen
              </button>
            )}
            <a href={liveStream.playerUrl} target="_blank" rel="noreferrer">
              Open player
            </a>
            <a href={liveStream.pageUrl} target="_blank" rel="noreferrer">
              Official page
            </a>
          </div>
        </div>
        <div className="stream-frame">
          <iframe
            src={liveStream.playerUrl}
            title={liveStream.title}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </div>
      <aside className="stream-side">
        <div>
          <span>Source</span>
          <strong>Eurovision.ua</strong>
          <p>If the embedded player refuses to load, use the official page button above.</p>
        </div>
        <div>
          <span>Best setup</span>
          <strong>Stream + scorecard</strong>
          <p>Keep this tab open for watching, then jump back to Scorecard when you need to rate songs.</p>
        </div>
      </aside>
    </section>
  );
}

function exportCsv(scorebook) {
  const headers = [
    "Running order",
    "Country",
    "Artist",
    "Song",
    ...categories.map((category) => `${PEOPLE[0].label} ${category.label}`),
    `${PEOPLE[0].label} Total`,
    `${PEOPLE[0].label} Average`,
    ...categories.map((category) => `${PEOPLE[1].label} ${category.label}`),
    `${PEOPLE[1].label} Total`,
    `${PEOPLE[1].label} Average`,
    "Photo",
    `${PEOPLE[0].label} Notes`,
    `${PEOPLE[1].label} Notes`,
    "Source",
  ];
  const rows = entries.map((entry) => {
    const first = scorebook[PRIMARY_PLAYER_KEY][entry.country];
    const second = scorebook[SECONDARY_PLAYER_KEY][entry.country];
    return [
      entry.order,
      entry.country,
      entry.artist,
      entry.song,
      ...categories.map((category) => first.scores[category.key] || 0),
      scoreTotal(first),
      scoreAverage(first),
      ...categories.map((category) => second.scores[category.key] || 0),
      scoreTotal(second),
      scoreAverage(second),
      artistPhotos[entry.country] || "",
      first.notes,
      second.notes,
      entry.source,
    ];
  });

  const csv = [headers, ...rows]
    .map((row) =>
      row
        .map((value) => `"${String(value).replaceAll('"', '""')}"`)
        .join(","),
    )
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "eurovision-night-scorecard-players.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [scorebook, setScorebook] = useScoreState();
  const [bingoState, setBingoState] = useBingoState();
  const [panelSizes, setPanelSizes] = usePanelLayout();
  const [winnerPredictions, setWinnerPredictions] = useWinnerPredictions();
  const [rankingLimit, setRankingLimit] = useRankingLimit();
  const [liveResults, setLiveResults] = useLiveResults();
  const [activeView, setActiveView] = useState(() =>
    window.location.hash === "#pingo"
      ? "pingo"
      : window.location.hash === "#compare"
        ? "compare"
        : window.location.hash === "#stream"
          ? "stream"
          : window.location.hash === "#results"
            ? "results"
          : "scorecard",
  );
  const [selectedCountry, setSelectedCountry] = useState(entries[0].country);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const workspaceRef = useRef(null);
  const resizeDragRef = useRef(null);

  useEffect(() => {
    const nextHash =
      activeView === "pingo"
        ? "#pingo"
        : activeView === "compare"
          ? "#compare"
          : activeView === "stream"
            ? "#stream"
            : activeView === "results"
              ? "#results"
            : "#scorecard";
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
    window.scrollTo(0, 0);
  }, [activeView]);

  useEffect(() => {
    function syncViewFromHash() {
      setActiveView(
        window.location.hash === "#pingo"
          ? "pingo"
          : window.location.hash === "#compare"
            ? "compare"
            : window.location.hash === "#stream"
              ? "stream"
              : window.location.hash === "#results"
                ? "results"
            : "scorecard",
      );
    }
    window.addEventListener("hashchange", syncViewFromHash);
    return () => window.removeEventListener("hashchange", syncViewFromHash);
  }, []);

  const selectedEntry =
    entries.find((entry) => entry.country === selectedCountry) || entries[0];

  const visibleEntries = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return entries.filter((entry) => {
      const first = scorebook[PRIMARY_PLAYER_KEY][entry.country];
      const second = scorebook[SECONDARY_PLAYER_KEY][entry.country];
      const matchesQuery =
        !normalizedQuery ||
        [entry.country, entry.artist, entry.song]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);
      const matchesFilter =
        filter === "All" ||
        (filter === "Unscored" && scoreTotal(first) === 0 && scoreTotal(second) === 0) ||
        (filter === "Starred" && (first.starred || second.starred));
      return matchesQuery && matchesFilter;
    });
  }, [filter, query, scorebook]);

  const rankings = useMemo(
    () =>
      PEOPLE.reduce((acc, person) => {
        acc[person.key] = buildRanking(scorebook[person.key]);
        return acc;
      }, {}),
    [scorebook],
  );
  const totals = useMemo(() => buildDuoHeaderTotals(scorebook), [scorebook]);
  const workspaceStyle = {
    "--running-fr": `${panelSizes.running}fr`,
    "--detail-fr": `${panelSizes.detail}fr`,
    "--ranking-fr": `${panelSizes.ranking}fr`,
  };

  function resetScores() {
    if (window.confirm("Reset both player scorecards for tonight?")) {
      setScorebook(buildInitialScorebook());
      setSelectedCountry(entries[0].country);
    }
  }

  function beginPanelResize(split, event) {
    if (!workspaceRef.current || window.matchMedia("(max-width: 1180px)").matches) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeDragRef.current = {
      split,
      startX: event.clientX,
      startSizes: panelSizes,
    };
    document.body.classList.add("is-resizing-panels");
  }

  function movePanelResize(event) {
    const drag = resizeDragRef.current;
    if (!drag || !workspaceRef.current) return;
    event.preventDefault();

    const width = workspaceRef.current.getBoundingClientRect().width || window.innerWidth;
    const totalFr = drag.startSizes.running + drag.startSizes.detail + drag.startSizes.ranking;
    const delta = ((event.clientX - drag.startX) / width) * totalFr;
    setPanelSizes(resizePanelPair(drag.startSizes, drag.split, delta));
  }

  function endPanelResize(event) {
    if (!resizeDragRef.current) return;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    resizeDragRef.current = null;
    document.body.classList.remove("is-resizing-panels");
  }

  function resizeWithKeyboard(split, event) {
    const step = event.shiftKey ? 0.14 : 0.06;
    const keyDeltas = {
      ArrowLeft: -step,
      ArrowRight: step,
      Home: -10,
      End: 10,
    };

    if (!(event.key in keyDeltas)) return;
    event.preventDefault();
    setPanelSizes((current) => resizePanelPair(current, split, keyDeltas[event.key]));
  }

  useEffect(() => () => document.body.classList.remove("is-resizing-panels"), []);

  return (
    <main className="app-shell">
      <div className="stage-light stage-light-one" />
      <div className="stage-light stage-light-two" />
      <Header
        totals={totals}
        activeView={activeView}
        setActiveView={setActiveView}
        onReset={resetScores}
        onExport={() => exportCsv(scorebook)}
      />
      <CountdownStrip />
      {activeView === "scorecard" ? (
        <>
          <Toolbar
            query={query}
            setQuery={setQuery}
            filter={filter}
            setFilter={setFilter}
          />
          <div className="workspace-grid" ref={workspaceRef} style={workspaceStyle}>
            <RunningOrder
              visibleEntries={visibleEntries}
              scorebook={scorebook}
              selectedCountry={selectedCountry}
              setSelectedCountry={setSelectedCountry}
              setScorebook={setScorebook}
            />
            <PanelSplitter
              split="runningDetail"
              label="Resize running order and scoring panels"
              value={splitterValue(panelSizes, "runningDetail")}
              onPointerDown={beginPanelResize}
              onPointerMove={movePanelResize}
              onPointerUp={endPanelResize}
              onKeyDown={resizeWithKeyboard}
              onReset={() => setPanelSizes(DEFAULT_PANEL_SIZES)}
            />
            <DetailPanel
              entry={selectedEntry}
              scorebook={scorebook}
              setScorebook={setScorebook}
            />
            <PanelSplitter
              split="detailRanking"
              label="Resize scoring and ranking panels"
              value={splitterValue(panelSizes, "detailRanking")}
              onPointerDown={beginPanelResize}
              onPointerMove={movePanelResize}
              onPointerUp={endPanelResize}
              onKeyDown={resizeWithKeyboard}
              onReset={() => setPanelSizes(DEFAULT_PANEL_SIZES)}
            />
            <div className="duet-side">
              <PredictionPanel
                winnerPredictions={winnerPredictions}
                setWinnerPredictions={setWinnerPredictions}
              />
              <RankingLimitSwitch
                rankingLimit={rankingLimit}
                setRankingLimit={setRankingLimit}
              />
              <RankingBoard
                ranking={rankings[PRIMARY_PLAYER_KEY]}
                title={`${PEOPLE[0].label}'s Top ${rankingLimit}`}
                subtitle=""
                limit={rankingLimit}
              />
              <RankingBoard
                ranking={rankings[SECONDARY_PLAYER_KEY]}
                title={`${PEOPLE[1].label}'s Top ${rankingLimit}`}
                subtitle=""
                limit={rankingLimit}
              />
            </div>
          </div>
        </>
      ) : activeView === "stream" ? (
        <StreamPage />
      ) : activeView === "results" ? (
        <ResultsPage
          liveResults={liveResults}
          setLiveResults={setLiveResults}
          scorebook={scorebook}
        />
      ) : activeView === "compare" ? (
        <ComparePage
          scorebook={scorebook}
          liveResults={liveResults}
          rankingLimit={rankingLimit}
          setRankingLimit={setRankingLimit}
        />
      ) : (
        <PingoPage bingoState={bingoState} setBingoState={setBingoState} />
      )}
    </main>
  );
}
