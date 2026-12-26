import './styles.css';
import { GameEngine } from './game/engine';
import { PALETTE, type HudSnapshot, type LeaderboardEntry } from './game/types';

function qs<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

const canvas = qs<HTMLCanvasElement>('game-canvas');
const hud = qs<HTMLElement>('hud');
const hudScore = qs<HTMLElement>('hud-score');
const hudCombo = qs<HTMLElement>('hud-combo');
const hudLives = qs<HTMLElement>('hud-lives');
const hudCommand = qs<HTMLElement>('hud-command');
const hudFuseFill = qs<HTMLElement>('hud-fuse-fill');
const hudTwist = qs<HTMLElement>('hud-twist');
const hudBlitz = qs<HTMLElement>('hud-blitz');
const hudTier = qs<HTMLElement>('hud-tier');
const btnMuteHud = qs<HTMLButtonElement>('btn-mute-hud');

const screenTitle = qs<HTMLElement>('screen-title');
const titleEmblem = qs<HTMLImageElement>('title-emblem');
const modeBoothBtn = qs<HTMLButtonElement>('mode-booth');
const modeSoloBtn = qs<HTMLButtonElement>('mode-solo');
const btnPlay = qs<HTMLButtonElement>('btn-play');
const btnMuteTitle = qs<HTMLButtonElement>('btn-mute-title');
const titleTag = qs<HTMLElement>('title-tag');
const btnRerollTitle = qs<HTMLButtonElement>('btn-reroll-title');
const titleLeaderboard = qs<HTMLOListElement>('title-leaderboard');

const overlayIntro = qs<HTMLElement>('overlay-intro');
const introIcon = qs<HTMLElement>('intro-icon');
const introWord = qs<HTMLElement>('intro-word');
const introHint = qs<HTMLElement>('intro-hint');

const overlayResult = qs<HTMLElement>('overlay-result');
const resultWord = qs<HTMLElement>('result-word');
const resultPoints = qs<HTMLElement>('result-points');
const resultTwist = qs<HTMLElement>('result-twist');

const overlayVote = qs<HTMLElement>('overlay-vote');
const voteTimerFill = qs<HTMLElement>('vote-timer-fill');
const voteOpt0 = qs<HTMLButtonElement>('vote-opt-0');
const voteOpt1 = qs<HTMLButtonElement>('vote-opt-1');
const voteTitle0 = qs<HTMLElement>('vote-title-0');
const voteDesc0 = qs<HTMLElement>('vote-desc-0');
const voteBar0 = qs<HTMLElement>('vote-bar-0');
const voteCount0 = qs<HTMLElement>('vote-count-0');
const voteTag0 = qs<HTMLElement>('vote-tag-0');
const voteTitle1 = qs<HTMLElement>('vote-title-1');
const voteDesc1 = qs<HTMLElement>('vote-desc-1');
const voteBar1 = qs<HTMLElement>('vote-bar-1');
const voteCount1 = qs<HTMLElement>('vote-count-1');
const voteTag1 = qs<HTMLElement>('vote-tag-1');

const screenGameOver = qs<HTMLElement>('screen-gameover');
const goReason = qs<HTMLElement>('go-reason');
const goScore = qs<HTMLElement>('go-score');
const goNewBest = qs<HTMLElement>('go-new-best');
const goRounds = qs<HTMLElement>('go-rounds');
const goCombo = qs<HTMLElement>('go-combo');
const goTier = qs<HTMLElement>('go-tier');
const goRank = qs<HTMLElement>('go-rank');
const goTag = qs<HTMLElement>('go-tag');
const goLeaderboard = qs<HTMLOListElement>('go-leaderboard');
const btnRerollGo = qs<HTMLButtonElement>('btn-reroll-go');
const btnRestart = qs<HTMLButtonElement>('btn-restart');
const btnHome = qs<HTMLButtonElement>('btn-home');

// Reveal optional Higgsfield/Krita title emblem automatically if present
titleEmblem.addEventListener('load', () => titleEmblem.classList.remove('hidden'));
titleEmblem.addEventListener('error', () => titleEmblem.classList.add('hidden'));

function renderLeaderboard(
  listEl: HTMLOListElement,
  entries: LeaderboardEntry[],
  limit: number,
  highlightId?: string
): void {
  const slice = entries.slice(0, limit);
  listEl.innerHTML = '';
  slice.forEach((entry, idx) => {
    const li = document.createElement('li');
    li.className = `lb-row${entry.id === highlightId ? ' is-me' : ''}`;

    const rank = document.createElement('span');
    rank.className = 'lb-rank';
    rank.textContent = `#${idx + 1}`;

    const tag = document.createElement('span');
    tag.className = 'lb-tag';
    tag.textContent = entry.tag;

    const rounds = document.createElement('span');
    rounds.className = 'lb-rounds';
    rounds.textContent = `${entry.rounds} CLR`;

    const score = document.createElement('span');
    score.className = 'lb-score';
    score.textContent = entry.score.toLocaleString();

    li.append(rank, tag, rounds, score);
    listEl.appendChild(li);
  });
}

let lastBoardKey = '';

function updateUI(snap: HudSnapshot): void {
  const showHud =
    snap.phase === 'intro' ||
    snap.phase === 'play' ||
    snap.phase === 'result' ||
    snap.phase === 'vote';

  hud.classList.toggle('hidden', !showHud);
  screenTitle.classList.toggle('hidden', snap.phase !== 'title');
  overlayIntro.classList.toggle('hidden', snap.phase !== 'intro');
  overlayResult.classList.toggle('hidden', snap.phase !== 'result');
  overlayVote.classList.toggle('hidden', snap.phase !== 'vote');
  screenGameOver.classList.toggle('hidden', snap.phase !== 'gameover');

  const muteGlyph = snap.muted ? '🔇' : '🔊';
  btnMuteHud.textContent = muteGlyph;
  btnMuteTitle.textContent = muteGlyph;

  if (snap.phase === 'title') {
    modeBoothBtn.classList.toggle('active', snap.mode === 'booth');
    modeSoloBtn.classList.toggle('active', snap.mode === 'solo');
    titleTag.textContent = snap.playerTag;

    const boardKey = `t:${snap.leaderboard.map((e) => `${e.id}:${e.tag}:${e.score}`).join('|')}`;
    if (boardKey !== lastBoardKey) {
      lastBoardKey = boardKey;
      renderLeaderboard(titleLeaderboard, snap.leaderboard, 4);
    }
    return;
  }

  if (showHud) {
    hudScore.textContent = snap.score.toLocaleString();
    hudBlitz.textContent = `${Math.ceil(snap.blitzTimeLeft)}s`;
    hudTier.textContent = String(snap.tier);

    if (snap.combo >= 2) {
      const mult = Math.min(5, 1 + Math.floor((snap.combo - 1) / 2));
      hudCombo.textContent = `${snap.combo} STREAK · ×${mult}`;
      hudCombo.classList.remove('hidden');
    } else {
      hudCombo.classList.add('hidden');
    }

    hudLives.innerHTML = '';
    for (let i = 0; i < snap.maxLives; i++) {
      const pip = document.createElement('span');
      pip.className = `life-pip${i >= snap.lives ? ' lost' : ''}`;
      hudLives.appendChild(pip);
    }

    if (snap.activeMeta) {
      hudCommand.textContent = snap.activeMeta.command;
      hudCommand.style.color = snap.activeMeta.accent;
    }

    const ratio =
      snap.roundDuration > 0
        ? Math.max(0, Math.min(1, snap.roundTimeLeft / snap.roundDuration))
        : 0;
    hudFuseFill.style.width = `${ratio * 100}%`;
    hudFuseFill.classList.toggle('urgent', snap.roundTimeLeft <= 1.8 && snap.phase === 'play');

    if (snap.activeTwist) {
      hudTwist.textContent = `${snap.activeTwist.label} · ${snap.activeTwist.shortDesc}`;
      hudTwist.style.background = snap.activeTwist.accent;
      hudTwist.classList.remove('hidden');
    } else {
      hudTwist.classList.add('hidden');
    }
  }

  if (snap.phase === 'intro' && snap.activeMeta) {
    introIcon.textContent = snap.activeMeta.icon;
    introIcon.style.color = snap.activeMeta.accent;
    introWord.textContent = snap.activeMeta.command;
    introWord.style.color = PALETTE.white;
    introHint.textContent = snap.activeMeta.hint;
  }

  if (snap.phase === 'result' && snap.lastOutcome) {
    resultWord.textContent = snap.lastOutcome.label;
    resultWord.style.color = snap.lastOutcome.success ? PALETTE.mint : PALETTE.coral;
    resultPoints.textContent = snap.lastOutcome.success
      ? `+${snap.lastOutcome.points.toLocaleString()}`
      : 'LIFE LOST';
    resultPoints.style.color = snap.lastOutcome.success ? PALETTE.mint : PALETTE.coral;
    if (snap.lastOutcome.twistTag) {
      resultTwist.textContent = snap.lastOutcome.twistTag;
      resultTwist.classList.remove('hidden');
    } else {
      resultTwist.classList.add('hidden');
    }
  }

  if (snap.phase === 'vote' && snap.vote) {
    const v = snap.vote;
    const total = Math.max(1, v.options[0].votes + v.options[1].votes);
    voteTimerFill.style.width = `${(v.timeLeft / Math.max(0.1, v.duration)) * 100}%`;

    voteTitle0.textContent = v.options[0].twist.label;
    voteTitle0.style.color = v.options[0].twist.accent;
    voteDesc0.textContent = v.options[0].twist.shortDesc;
    voteBar0.style.width = `${(v.options[0].votes / total) * 100}%`;
    voteBar0.style.background = v.options[0].twist.accent;
    voteCount0.textContent = String(v.options[0].votes);
    voteTag0.textContent = v.options[0].voterTag;
    voteOpt0.classList.toggle('picked', v.playerChoice === 0);

    voteTitle1.textContent = v.options[1].twist.label;
    voteTitle1.style.color = v.options[1].twist.accent;
    voteDesc1.textContent = v.options[1].twist.shortDesc;
    voteBar1.style.width = `${(v.options[1].votes / total) * 100}%`;
    voteBar1.style.background = v.options[1].twist.accent;
    voteCount1.textContent = String(v.options[1].votes);
    voteTag1.textContent = v.options[1].voterTag;
    voteOpt1.classList.toggle('picked', v.playerChoice === 1);
  }

  if (snap.phase === 'gameover' && snap.gameover) {
    const g = snap.gameover;
    goReason.textContent = g.reason === 'time' ? 'BLITZ COMPLETE · SURVIVED!' : 'ELIMINATED';
    goScore.textContent = g.score.toLocaleString();
    goNewBest.classList.toggle('hidden', !g.isNewBest);
    goRounds.textContent = String(g.roundsCleared);
    goCombo.textContent = `×${g.bestCombo}`;
    goTier.textContent = String(g.tier);
    goRank.textContent = `#${g.rank}`;
    goTag.textContent = g.playerTag;

    const boardKey = `g:${g.entryId}:${snap.leaderboard.map((e) => `${e.id}:${e.tag}:${e.score}`).join('|')}`;
    if (boardKey !== lastBoardKey) {
      lastBoardKey = boardKey;
      renderLeaderboard(goLeaderboard, snap.leaderboard, 6, g.entryId);
    }
  }
}

const engine = new GameEngine(canvas, updateUI);
engine.startLoop();

// UI Listeners
modeBoothBtn.addEventListener('click', () => engine.setMode('booth'));
modeSoloBtn.addEventListener('click', () => engine.setMode('solo'));
btnPlay.addEventListener('click', () => engine.startRun());
btnRestart.addEventListener('click', () => engine.startRun());
btnHome.addEventListener('click', () => engine.returnToTitle());
btnMuteHud.addEventListener('click', () => engine.toggleMute());
btnMuteTitle.addEventListener('click', () => engine.toggleMute());
btnRerollTitle.addEventListener('click', () => engine.rerollTag());
btnRerollGo.addEventListener('click', () => engine.rerollTag());
voteOpt0.addEventListener('click', () => engine.castVote(0));
voteOpt1.addEventListener('click', () => engine.castVote(1));

// Pointer / Touch Events
canvas.addEventListener('pointermove', (e) => {
  engine.setPointer(e.clientX, e.clientY, true);
});
canvas.addEventListener('pointerleave', (e) => {
  engine.setPointer(e.clientX, e.clientY, false);
});
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture?.(e.pointerId);
  engine.handlePointerDown(e.clientX, e.clientY);
});
canvas.addEventListener('pointerup', () => engine.handlePointerUp());
canvas.addEventListener('pointercancel', () => engine.handlePointerUp());

// Keyboard Events
window.addEventListener('keydown', (e) => {
  if (
    ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
  ) {
    e.preventDefault();
  }
  if (!e.repeat) {
    engine.handleKeyDown(e.code);
  }
});
window.addEventListener('keyup', (e) => engine.handleKeyUp(e.code));
window.addEventListener('resize', () => engine.resize());
