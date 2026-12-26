import QRCode from 'qrcode';
import './styles.css';
import { GameEngine } from './game/engine';
import { PALETTE, type HudSnapshot, type LeaderboardEntry } from './game/types';

function qs<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

const SVG_SOUND_ON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/></svg>';
const SVG_SOUND_OFF =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/></svg>';

const arenaVideo = qs<HTMLVideoElement>('arena-video');
const videoScrim = qs<HTMLElement>('video-scrim');
const canvas = qs<HTMLCanvasElement>('game-canvas');

const hud = qs<HTMLElement>('hud');
const hudScore = qs<HTMLElement>('hud-score');
const hudCombo = qs<HTMLElement>('hud-combo');
const hudLives = qs<HTMLElement>('hud-lives');
const hudCode = qs<HTMLElement>('hud-code');
const hudCommand = qs<HTMLElement>('hud-command');
const hudFuseFill = qs<HTMLElement>('hud-fuse-fill');
const hudTwist = qs<HTMLElement>('hud-twist');
const hudCrowdPill = qs<HTMLElement>('hud-crowd-pill');
const hudCrowdText = qs<HTMLElement>('hud-crowd-text');
const hudBlitz = qs<HTMLElement>('hud-blitz');
const hudTier = qs<HTMLElement>('hud-tier');
const btnMuteHud = qs<HTMLButtonElement>('btn-mute-hud');

const raceStrip = qs<HTMLElement>('race-strip');
const raceCode = qs<HTMLElement>('race-code');
const raceList = qs<HTMLOListElement>('race-list');

const screenTitle = qs<HTMLElement>('screen-title');
const serverStatus = qs<HTMLElement>('server-status');
const titleEmblem = qs<HTMLImageElement>('title-emblem');
const fallbackCrest = qs<HTMLElement>('fallback-crest');
const playerNameInput = qs<HTMLInputElement>('player-name-input');
const modeBoothBtn = qs<HTMLButtonElement>('mode-booth');
const modeSoloBtn = qs<HTMLButtonElement>('mode-solo');
const btnPlay = qs<HTMLButtonElement>('btn-play');
const btnCreateRoom = qs<HTMLButtonElement>('btn-create-room');
const joinCodeInput = qs<HTMLInputElement>('join-code-input');
const btnJoinRoom = qs<HTMLButtonElement>('btn-join-room');
const roomErrorEl = qs<HTMLElement>('room-error');
const btnMuteTitle = qs<HTMLButtonElement>('btn-mute-title');
const titleLeaderboard = qs<HTMLOListElement>('title-leaderboard');

const qrPanel = qs<HTMLElement>('qr-panel');
const qrCanvas = qs<HTMLCanvasElement>('qr-canvas');
const qrUrlEl = qs<HTMLElement>('qr-url');
const qrFansEl = qs<HTMLElement>('qr-fans');
const qrStatusEl = qs<HTMLElement>('qr-status');

const screenLobby = qs<HTMLElement>('screen-lobby');
const lobbyCode = qs<HTMLElement>('lobby-code');
const lobbyQrCanvas = qs<HTMLCanvasElement>('lobby-qr-canvas');
const lobbyJoinUrl = qs<HTMLElement>('lobby-join-url');
const lobbyHostControls = qs<HTMLElement>('lobby-host-controls');
const lobbyModeBooth = qs<HTMLButtonElement>('lobby-mode-booth');
const lobbyModeSolo = qs<HTMLButtonElement>('lobby-mode-solo');
const lobbyPlayerCount = qs<HTMLElement>('lobby-player-count');
const lobbyPlayers = qs<HTMLUListElement>('lobby-players');
const btnLobbyStart = qs<HTMLButtonElement>('btn-lobby-start');
const btnLobbyLeave = qs<HTMLButtonElement>('btn-lobby-leave');
const lobbyWaitNote = qs<HTMLElement>('lobby-wait-note');

const overlayIntro = qs<HTMLElement>('overlay-intro');
const introCode = qs<HTMLElement>('intro-code');
const introWord = qs<HTMLElement>('intro-word');
const introHint = qs<HTMLElement>('intro-hint');

const overlayResult = qs<HTMLElement>('overlay-result');
const resultWord = qs<HTMLElement>('result-word');
const resultPoints = qs<HTMLElement>('result-points');
const resultTwist = qs<HTMLElement>('result-twist');

const overlayVote = qs<HTMLElement>('overlay-vote');
const voteSourceLabel = qs<HTMLElement>('vote-source-label');
const voteFanCount = qs<HTMLElement>('vote-fan-count');
const voteTimerFill = qs<HTMLElement>('vote-timer-fill');
const voteOpt0 = qs<HTMLButtonElement>('vote-opt-0');
const voteOpt1 = qs<HTMLButtonElement>('vote-opt-1');
const voteCat0 = qs<HTMLElement>('vote-cat-0');
const voteTitle0 = qs<HTMLElement>('vote-title-0');
const voteDesc0 = qs<HTMLElement>('vote-desc-0');
const voteBar0 = qs<HTMLElement>('vote-bar-0');
const voteCount0 = qs<HTMLElement>('vote-count-0');
const voteTag0 = qs<HTMLElement>('vote-tag-0');
const voteCat1 = qs<HTMLElement>('vote-cat-1');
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
const goRoomWrap = qs<HTMLElement>('go-room-wrap');
const goRoomCode = qs<HTMLElement>('go-room-code');
const goRoomList = qs<HTMLOListElement>('go-room-list');
const goTag = qs<HTMLElement>('go-tag');
const goLeaderboard = qs<HTMLOListElement>('go-leaderboard');
const btnRestart = qs<HTMLButtonElement>('btn-restart');
const btnHome = qs<HTMLButtonElement>('btn-home');

titleEmblem.addEventListener('load', () => {
  if (titleEmblem.naturalWidth > 0) {
    titleEmblem.classList.remove('hidden');
    fallbackCrest.classList.add('hidden');
  }
});
titleEmblem.addEventListener('error', () => {
  titleEmblem.classList.add('hidden');
  fallbackCrest.classList.remove('hidden');
});

function renderLeaderboard(
  listEl: HTMLOListElement,
  entries: LeaderboardEntry[],
  limit: number,
  highlightId?: string
): void {
  const slice = entries.slice(0, limit);
  listEl.innerHTML = '';

  if (slice.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'lb-empty';
    empty.textContent = 'NO RECORDS YET — CLAIM #1';
    listEl.appendChild(empty);
    return;
  }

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
let lastQrUrl = '';
let lastLobbyQr = '';

function updateQr(canvasEl: HTMLCanvasElement, url: string, size: number): void {
  void QRCode.toCanvas(canvasEl, url, {
    width: size,
    margin: 1,
    color: { dark: '#040811', light: '#ffffff' },
  }).catch(() => {});
}

function updateUI(snap: HudSnapshot): void {
  const showHud =
    snap.phase === 'intro' ||
    snap.phase === 'play' ||
    snap.phase === 'result' ||
    snap.phase === 'vote';

  const showVideoBg =
    snap.phase === 'title' || snap.phase === 'lobby' || snap.phase === 'gameover';
  arenaVideo.classList.toggle('hidden-bg', !showVideoBg);
  videoScrim.classList.toggle('hidden-bg', !showVideoBg);

  hud.classList.toggle('hidden', !showHud);
  screenTitle.classList.toggle('hidden', snap.phase !== 'title');
  screenLobby.classList.toggle('hidden', snap.phase !== 'lobby');
  overlayIntro.classList.toggle('hidden', snap.phase !== 'intro');
  overlayResult.classList.toggle('hidden', snap.phase !== 'result');
  overlayVote.classList.toggle('hidden', snap.phase !== 'vote');
  screenGameOver.classList.toggle('hidden', snap.phase !== 'gameover');

  const iconSvg = snap.muted ? SVG_SOUND_OFF : SVG_SOUND_ON;
  btnMuteHud.innerHTML = iconSvg;
  btnMuteTitle.innerHTML = iconSvg;

  serverStatus.textContent = snap.serverConnected ? 'SERVER LIVE' : 'OFFLINE · LOCAL SAVE';
  serverStatus.style.color = snap.serverConnected ? PALETTE.mint : PALETTE.gold;

  if (snap.voteUrl && snap.voteUrl !== lastQrUrl) {
    lastQrUrl = snap.voteUrl;
    qrUrlEl.textContent = snap.voteUrl;
    updateQr(qrCanvas, snap.voteUrl, 84);
  }
  qrFansEl.textContent = String(snap.liveFans);
  qrStatusEl.textContent = snap.liveFans > 0 ? 'CROWD LINK LIVE' : 'CROWD LINK READY';

  const showRace =
    showHud && Boolean(snap.room && snap.room.status === 'playing' && snap.room.players.length > 1);
  raceStrip.classList.toggle('hidden', !showRace);
  if (showRace && snap.room) {
    raceCode.textContent = snap.room.code;
    raceList.innerHTML = '';
    snap.room.players.forEach((p, idx) => {
      const li = document.createElement('li');
      li.className = `race-row${p.id === snap.clientId ? ' is-me' : ''}${p.eliminated ? ' out' : ''}`;
      const r = document.createElement('span');
      r.textContent = String(idx + 1);
      const t = document.createElement('span');
      t.textContent = p.tag;
      const s = document.createElement('span');
      s.textContent = p.eliminated ? 'OUT' : p.finished ? `${p.score}*` : p.score.toLocaleString();
      li.append(r, t, s);
      raceList.appendChild(li);
    });
  }

  if (snap.phase === 'title') {
    modeBoothBtn.classList.toggle('active', snap.mode === 'booth');
    modeSoloBtn.classList.toggle('active', snap.mode === 'solo');
    qrPanel.classList.toggle('hidden', snap.mode !== 'booth');

    if (snap.roomError) {
      roomErrorEl.textContent = snap.roomError;
      roomErrorEl.classList.remove('hidden');
    } else {
      roomErrorEl.classList.add('hidden');
    }

    const boardKey = `t:${snap.leaderboard.map((e) => `${e.id}:${e.score}`).join('|')}`;
    if (boardKey !== lastBoardKey) {
      lastBoardKey = boardKey;
      renderLeaderboard(titleLeaderboard, snap.leaderboard, 4);
    }
    return;
  }

  if (snap.phase === 'lobby' && snap.room) {
    const r = snap.room;
    const isHost = r.hostId === snap.clientId;
    lobbyCode.textContent = r.code;
    const joinUrl = `${snap.baseJoinUrl}?room=${r.code}`;
    lobbyJoinUrl.textContent = joinUrl;
    if (joinUrl !== lastLobbyQr) {
      lastLobbyQr = joinUrl;
      updateQr(lobbyQrCanvas, joinUrl, 108);
    }

    lobbyHostControls.classList.toggle('hidden', !isHost);
    btnLobbyStart.classList.toggle('hidden', !isHost);
    lobbyWaitNote.classList.toggle('hidden', isHost);

    lobbyModeBooth.classList.toggle('active', r.mode === 'booth');
    lobbyModeSolo.classList.toggle('active', r.mode === 'solo');

    lobbyPlayerCount.textContent = String(r.players.length);
    lobbyPlayers.innerHTML = '';
    r.players.forEach((p) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = p.tag;
      li.appendChild(name);
      if (p.isHost) {
        const badge = document.createElement('small');
        badge.textContent = 'HOST';
        li.appendChild(badge);
      }
      lobbyPlayers.appendChild(li);
    });
    return;
  }

  if (showHud) {
    hudScore.textContent = snap.score.toLocaleString();
    hudBlitz.textContent = `${Math.ceil(snap.blitzTimeLeft)}s`;
    hudTier.textContent = String(snap.tier);

    if (snap.mode === 'booth') {
      hudCrowdPill.classList.remove('hidden');
      hudCrowdText.textContent = snap.liveFans > 0 ? `LIVE · ${snap.liveFans}` : 'SIM CROWD';
    } else {
      hudCrowdPill.classList.add('hidden');
    }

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
      hudCode.textContent = snap.activeMeta.code;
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
      hudTwist.textContent = `${snap.activeTwist.category}: ${snap.activeTwist.label} · ${snap.activeTwist.shortDesc}`;
      hudTwist.style.background = snap.activeTwist.accent;
      hudTwist.classList.remove('hidden');
    } else {
      hudTwist.classList.add('hidden');
    }
  }

  if (snap.phase === 'intro' && snap.activeMeta) {
    introCode.textContent = `CHALLENGE ${snap.activeMeta.code}`;
    introCode.style.color = snap.activeMeta.accent;
    introWord.textContent = snap.activeMeta.command;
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
    voteSourceLabel.textContent = v.isLive
      ? 'LIVE PHONE CROWD VOTE · TAP OR 1 / 2'
      : 'CROWD TWIST VOTE · PRESS 1 OR 2';
    voteFanCount.textContent = v.isLive ? `${v.liveFans} FANS LIVE` : 'SIMULATED CROWD';

    voteCat0.textContent = v.options[0].twist.category;
    voteCat0.style.color = v.options[0].twist.accent;
    voteTitle0.textContent = v.options[0].twist.label;
    voteTitle0.style.color = v.options[0].twist.accent;
    voteDesc0.textContent = v.options[0].twist.shortDesc;
    voteBar0.style.width = `${(v.options[0].votes / total) * 100}%`;
    voteBar0.style.background = v.options[0].twist.accent;
    voteCount0.textContent = String(v.options[0].votes);
    voteTag0.textContent = v.options[0].voterTag;
    voteOpt0.classList.toggle('picked', v.playerChoice === 0);

    voteCat1.textContent = v.options[1].twist.category;
    voteCat1.style.color = v.options[1].twist.accent;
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
    goReason.textContent = g.reason === 'time' ? 'MATCH COMPLETE' : 'ELIMINATED';
    goScore.textContent = g.score.toLocaleString();
    goNewBest.classList.toggle('hidden', !g.isNewBest);
    goRounds.textContent = String(g.roundsCleared);
    goCombo.textContent = `×${g.bestCombo}`;
    goTier.textContent = String(g.tier);
    goRank.textContent = `#${g.rank}`;
    goTag.textContent = g.playerTag;

    const showRoomResults = g.isRoomMatch && snap.room && snap.room.players.length > 1;
    goRoomWrap.classList.toggle('hidden', !showRoomResults);
    if (showRoomResults && snap.room) {
      goRoomCode.textContent = `ROOM ${snap.room.code}`;
      goRoomList.innerHTML = '';
      snap.room.players.forEach((p, idx) => {
        const li = document.createElement('li');
        li.className = `lb-row lb-room-row${p.id === snap.clientId ? ' is-me' : ''}`;
        const r = document.createElement('span');
        r.className = 'lb-rank';
        r.textContent = `#${idx + 1}`;
        const t = document.createElement('span');
        t.className = 'lb-tag';
        t.textContent = p.tag;
        const st = document.createElement('span');
        st.className = 'lb-dur';
        st.textContent = p.eliminated ? 'OUT' : p.finished ? 'DONE' : 'LIVE';
        const clr = document.createElement('span');
        clr.className = 'lb-rounds';
        clr.textContent = `${p.rounds} CLR`;
        const sc = document.createElement('span');
        sc.className = 'lb-score';
        sc.textContent = p.score.toLocaleString();
        li.append(r, t, st, clr, sc);
        goRoomList.appendChild(li);
      });
    }

    const canRematch = !g.isRoomMatch || snap.room?.hostId === snap.clientId;
    btnRestart.textContent = canRematch ? 'REMATCH' : 'WAITING FOR HOST';
    btnRestart.disabled = !canRematch;

    const boardKey = `g:${g.entryId}:${snap.leaderboard.map((e) => `${e.id}:${e.score}`).join('|')}`;
    if (boardKey !== lastBoardKey) {
      lastBoardKey = boardKey;
      renderLeaderboard(goLeaderboard, snap.leaderboard, 6, g.entryId);
    }
  }
}

const engine = new GameEngine(canvas, updateUI);

// Pre-fill auto-generated (or previously saved) callsign directly in the input
playerNameInput.value = engine.getPlayerTag();

const urlRoom = new URLSearchParams(window.location.search).get('room');
if (urlRoom) {
  joinCodeInput.value = urlRoom.toUpperCase().slice(0, 4);
}

engine.startLoop();

playerNameInput.addEventListener('input', () => {
  engine.clearRoomError();
  engine.setPlayerTag(playerNameInput.value);
});

playerNameInput.addEventListener('blur', () => {
  if (!engine.setPlayerTag(playerNameInput.value)) {
    playerNameInput.value = engine.getPlayerTag();
  }
});

modeBoothBtn.addEventListener('click', () => engine.setMode('booth'));
modeSoloBtn.addEventListener('click', () => engine.setMode('solo'));
lobbyModeBooth.addEventListener('click', () => engine.setMode('booth'));
lobbyModeSolo.addEventListener('click', () => engine.setMode('solo'));

btnPlay.addEventListener('click', () => engine.startRun(playerNameInput.value));
btnCreateRoom.addEventListener('click', () => engine.createRoom(playerNameInput.value));
btnJoinRoom.addEventListener('click', () =>
  engine.joinRoom(joinCodeInput.value, playerNameInput.value)
);
joinCodeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') engine.joinRoom(joinCodeInput.value, playerNameInput.value);
});
btnLobbyStart.addEventListener('click', () => engine.startRoomMatch());
btnLobbyLeave.addEventListener('click', () => engine.leaveRoom());

btnRestart.addEventListener('click', () => engine.startRun(playerNameInput.value));
btnHome.addEventListener('click', () => engine.returnToTitle());
btnMuteHud.addEventListener('click', () => engine.toggleMute());
btnMuteTitle.addEventListener('click', () => engine.toggleMute());
voteOpt0.addEventListener('click', () => engine.castVote(0));
voteOpt1.addEventListener('click', () => engine.castVote(1));

canvas.addEventListener('pointermove', (e) => engine.setPointer(e.clientX, e.clientY, true));
canvas.addEventListener('pointerleave', (e) => engine.setPointer(e.clientX, e.clientY, false));
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture?.(e.pointerId);
  engine.handlePointerDown(e.clientX, e.clientY);
});
canvas.addEventListener('pointerup', () => engine.handlePointerUp());
canvas.addEventListener('pointercancel', () => engine.handlePointerUp());

window.addEventListener('keydown', (e) => {
  const active = document.activeElement;
  const typing = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
  if (!typing && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  if (!e.repeat) engine.handleKeyDown(e.code);
});
window.addEventListener('keyup', (e) => engine.handleKeyUp(e.code));
window.addEventListener('resize', () => engine.resize());
