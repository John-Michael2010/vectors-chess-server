const fs = require('fs'), path = require('path');
const root = '/workspace/chessapp';
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const css = read('src/style.css');
let chessjs = read('vendor/chess.js');
/* chess.js 0.13.4 ships as an ES module; strip the export keywords so it can run as a
   plain script and publish the Chess global the app expects. */
chessjs = chessjs.replace(/^export\s+(const|let|var|class|function)\s/gm, '$1 ');
const leftover = chessjs.match(/^export\b/gm);
if (leftover) throw new Error('chess.js still has export statements: ' + leftover.length);
chessjs += '\nwindow.Chess = Chess;\n';
const sf = read('vendor/stockfish.js');
if (sf.includes('</script')) throw new Error('stockfish source contains </script');

const KEYS = ['wK','wQ','wR','wB','wN','wP','bK','bQ','bR','bB','bN','bP'];
const spriteCss = KEYS.map(k => {
  const svg = read('assets/' + k + '.svg').replace(/\s+/g, ' ').replace(/"/g, "'");
  return '.p-' + k + '{background-image:url("data:image/svg+xml,' + encodeURIComponent(svg) + '")}';
}).join('\n');

const jsFiles = ['src/00-util.js','src/05-profile.js','src/10-engine.js','src/20-board.js','src/30-puzzles.js','src/40-lessons.js','src/45-curriculum.js','src/50-integrity.js','src/60-lichess.js','src/70-app.js','src/75-screens.js','src/80-online.js','src/85-features.js'];
const js = jsFiles.map(read).join('\n\n');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#101216">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="description" content="Vectors Chess - play Stockfish, solve puzzles, follow lessons, watch Lichess.">
<title>Vectors Chess</title>
<style>
${css}
${spriteCss}
</style>
</head>
<body>
<div id="app">
  <header class="hdr">
    <div class="hdrTop">
      <div class="brand"><span class="bdot"></span>VECTORS<b>CHESS</b></div>
      <div class="engineChip" id="engineChip"><span class="dot"></span><span id="engineChipText">engine</span></div>
    </div>
    <div class="motto">Think Deeper. Play Stronger.</div>
  </header>

  <main id="main">
    <section class="screen" data-screen="play">
      <div class="hero">
        <button class="heroBtn primary" id="heroPlayPlayer">
          <b>Play a player</b>
          <span>Online, rated, versus a real person</span>
        </button>
        <button class="heroBtn" id="heroPlayBot">
          <b>Play the bot</b>
          <span>Nine levels, 800 to 2600</span>
        </button>
      </div>
      <div class="oppRow">
        <div class="opp">
          <div class="avatar" id="oppAvatar">SF</div>
          <div class="oppTxt">
            <div class="oppName" id="oppName">Stockfish 10</div>
            <div class="oppMeta" id="oppMeta">Club</div>
          </div>
        </div>
        <div class="matDiff" id="matDiff">0</div>
      </div>
      <div class="boardWrap">
        <div class="board" id="playBoard"></div>
        <div class="promo" id="promo" hidden>
          <div class="promoBox">
            <div class="promoTitle">Promote to</div>
            <div class="promoRow" id="promoRow"></div>
          </div>
        </div>
      </div>
      <div class="statusRow">
        <span id="playStatus">Your move</span>
        <span class="dim" id="plyCount">0 moves</span>
      </div>
      <div class="levels" id="levels">
        <button data-level="beginner">Beginner</button>
        <button data-level="club" class="on">Club</button>
        <button data-level="sharp">Sharp</button>
      </div>
      <div class="btnRow four">
        <button class="btn" id="btnHint">Hint</button>
        <button class="btn" id="btnUndo">Undo</button>
        <button class="btn" id="btnFlip">Flip</button>
        <button class="btn primary" id="btnNew">New</button>
      </div>
      <div class="moveList" id="moveList"><span class="dim">No moves yet.</span></div>
      <div class="resultCard" id="resultCard" hidden></div>
    </section>

    <section class="screen" data-screen="puzzles">
      <div class="secHead"><h2>Puzzles</h2><span class="chip lime" id="puzProgress">0 / 12</span></div>
      <div class="card puzCard">
        <div class="puzTop"><span class="chip lime" id="puzTag">Mate in 1</span><span class="chip dim" id="puzNum">#1</span></div>
        <div class="puzTitle" id="puzTitle">Find the mate</div>
        <div class="boardWrap"><div class="board" id="puzBoard"></div></div>
        <div class="puzMsg" id="puzMsg">White to move.</div>
        <div class="btnRow three">
          <button class="btn" id="puzHint">Hint</button>
          <button class="btn" id="puzRetry">Retry</button>
          <button class="btn primary" id="puzNext">Next</button>
        </div>
      </div>
      <div class="puzGrid" id="puzGrid"></div>
    </section>

    <section class="screen" data-screen="lessons">
      <div class="secHead"><h2>Lessons</h2><span class="chip" id="lessonProgressChip">0 of 0</span></div>
      <div class="lessonIntro">Eight levels, from moving the pieces to calculation. Every position here is checked by the engine before it ships, and every lesson is solved on the board, not read.</div>
      <div id="lessonLevels"></div>
    </section>

    <section class="screen" data-screen="lesson">
      <div class="secHead"><button class="backBtn" id="lessonBack">&larr; Lessons</button><span class="chip dim" id="lessonStep">1 / 3</span></div>
      <div class="card">
        <div class="lessonKicker" id="lessonKicker">Lesson</div>
        <h2 class="lessonTitle" id="lessonTitle"></h2>
        <div class="lessonConcept" id="lessonConcept"></div>
        <div class="taskBox" id="taskBox">
          <div class="taskPrompt" id="taskPrompt"></div>
          <div class="taskSide" id="taskSide"></div>
        </div>
        <div class="boardWrap" id="lessonBoardWrap"><div class="board" id="lessonBoard"></div></div>
        <div class="lessonFeedback" id="lessonFeedback"></div>
        <div class="btnRow three">
          <button class="btn" id="lessonHint">Hint</button>
          <button class="btn" id="lessonRetry">Retry</button>
          <button class="btn primary" id="lessonNext">Next</button>
        </div>
      </div>
    </section>

    <section class="screen" data-screen="players">
      <div class="secHead"><h2>Players</h2><span class="chip" id="lichessState">Lichess</span></div>
      <div class="card" id="profileCard"></div>
      <div class="card" id="plansCard">
        <div class="cardHead"><h3>Your plan</h3><span class="chip dim" id="planChip">free</span></div>
        <div class="list" id="plansList"><div class="dim pad">Sign in on the Online tab to see your plan.</div></div>
      </div>
      <div class="card" id="archiveCard">
        <div class="cardHead"><h3>Game archive</h3><span class="chip dim" id="archiveCount">0</span></div>
        <div class="list" id="archiveList"><div class="dim pad">Sign in on the Online tab to see your games.</div></div>
      </div>
      <div class="card" id="friendsCard">
        <div class="cardHead"><h3>Following</h3><span class="chip dim" id="followingCount">0</span></div>
        <div class="list" id="followingList"><div class="dim pad">Sign in to follow players.</div></div>
      </div>
      <div class="card" id="leaderCard">
        <div class="cardHead"><h3>Leaderboard</h3><span class="chip dim">server</span></div>
        <div class="list" id="leaderList"><div class="dim pad">Sign in to see the leaderboard.</div></div>
      </div>
      <div class="card">
        <div class="cardHead"><h3>Tournaments</h3><span class="chip dim">Lichess</span></div>
        <div class="list" id="tourList"><div class="dim pad">Loading tournaments...</div></div>
      </div>
      <div class="card">
        <div class="cardHead"><h3>Find a player</h3></div>
        <div class="searchRow"><input id="userInput" type="text" placeholder="Lichess username" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" id="userSearch">Search</button></div>
        <div id="userResult"></div>
      </div>
      <div class="card">
        <div class="cardHead"><h3>Watch now</h3><span class="chip dim">Lichess TV</span></div>
        <div class="list" id="tvList"><div class="dim pad">Loading top games...</div></div>
      </div>
      <div class="card">
        <div class="cardHead"><h3>Your games on this device</h3><span class="chip dim" id="gamesCount">0</span></div>
        <div class="list" id="gamesList"></div>
      </div>
    </section>

    <section class="screen" data-screen="online">
      <div class="secHead"><h2>Online</h2><span class="chip" id="srvState">offline</span></div>
      <div class="card">
        <div class="cardHead"><h3>Server</h3><span class="chip dim">self-hosted</span></div>
        <div class="searchRow"><input id="srvUrl" type="text" placeholder="http://localhost:8080" autocomplete="off" spellcheck="false"><button class="btn" id="srvSave">Connect</button></div>
        <div class="note" id="srvNote">Sign in to play rated games against other people.</div>
      </div>
      <div class="card" id="onlineAuth">
        <div class="cardHead"><h3>Sign in</h3><span class="chip dim">server account</span></div>
        <div class="searchRow" style="margin-bottom:8px"><input id="onName" type="text" placeholder="display name (optional)" autocomplete="nickname" autocapitalize="off" spellcheck="false" maxlength="20"></div>
        <div class="searchRow"><input id="onHandle" type="email" placeholder="email" autocomplete="email" autocapitalize="off" spellcheck="false"><input id="onPass" type="password" placeholder="password" autocomplete="current-password"></div>
        <div class="note" id="onNameNote">Your display name is what other players see. 3-20 letters, numbers or _, and it can be changed later.</div>
        <div class="btnRow two" style="margin-top:8px"><button class="btn" id="onSignup">Create account</button><button class="btn primary" id="onSignin">Sign in</button></div>
        <div class="authOr"><span>or</span></div>
        <button class="btn wide oauthBtn" id="onGoogle"><b class="oauthDot g">G</b> Continue with Google</button>
        <div class="oauthWhy" id="onGoogleWhy" hidden></div>
        <button class="btn wide oauthBtn" id="onFacebook"><b class="oauthDot f">f</b> Continue with Facebook</button>
        <div class="oauthWhy" id="onFacebookWhy" hidden></div>
        <button class="btn wide guestBtn" id="onGuest">Continue as guest</button>
        <div class="guestNote">A guest account starts in one tap and can play a person straight away. Add an email later and the same account keeps its rating, its games and its role.</div>
        <div class="authErr" id="onErr"></div>
        <div class="onlineWarn" id="onServerWarn" hidden></div>
      </div>
      <div class="card" id="onlineMe" hidden></div>
      <div class="card" id="onlineReportBox" hidden></div>
      <div class="card" id="onlineClaim" hidden></div>
      <div class="card" id="onlineLobby" hidden>
        <div class="cardHead"><h3>Lobby</h3><span class="chip dim" id="onOnlineCount">0</span></div>
        <div class="btnRow two"><button class="btn primary" id="onQueue">Find a game</button><button class="btn" id="onBot">Play the bot</button></div>
        <div id="onQueueState" class="queueState" hidden>
          <span class="pulse"></span> Looking for a player…
          <button class="btn" id="onQueueCancel" style="margin-left:auto;padding:6px 10px;font-size:11.5px">Cancel</button>
        </div>
        <div class="cardHead" style="margin-top:14px"><h3>Challenge a friend</h3></div>
        <div class="btnRow two"><button class="btn" id="onChallenge">Create a challenge</button><button class="btn" id="onJoinCode">Join with code</button></div>
        <div id="onChallengeBox" hidden>
          <div class="challengeCode"><span id="onCode">—</span><button class="btn" id="onCopyCode">Copy</button></div>
          <div class="note">Send this code to a friend. They open the app, go to Online, press "Join with code" and paste it.</div>
        </div>
        <div id="onJoinBox" hidden>
          <div class="searchRow" style="margin-top:8px"><input id="onJoinInput" type="text" placeholder="Challenge code" autocomplete="off" spellcheck="false"><button class="btn" id="onJoinGo">Join</button></div>
        </div>
        <div class="cardHead" style="margin-top:14px"><h3>Open challenges</h3><span class="chip dim" id="onOpenCount">0</span></div>
        <div class="list" id="onPlayers"></div>
      </div>
      <div class="card" id="onlineGame" hidden>
        <div class="cardHead"><h3 id="onGameTitle">Game</h3><span class="chip" id="onGameState">…</span></div>
        <div class="boardWrap"><div class="board" id="onBoard"></div></div>
        <div class="statusRow"><span id="onStatus">…</span><span class="dim" id="onMoves">0 moves</span></div>
        <div class="btnRow two"><button class="btn" id="onResign">Resign</button><button class="btn" id="onLeave">Back to lobby</button></div>
      </div>
      <div class="card" id="onTournaments" hidden>
        <div class="cardHead"><h3>Tournaments</h3><span class="chip dim">arena</span></div>
        <div class="list" id="onTourList"></div>
        <div class="searchRow" style="margin-top:8px"><input id="tourName" type="text" placeholder="New tournament name"><select id="tourFormat" class="sel"><option value="arena">Arena</option><option value="swiss">Swiss</option></select><button class="btn" id="tourCreate">Create</button></div>
      </div>
    </section>

    <section class="screen" data-screen="fair">
      <div class="card" id="modCard" hidden>
        <div class="cardHead"><h3>Moderator queue</h3><span class="chip dim" id="modCount">0</span></div>
        <div class="list" id="modList"></div>
      </div>
      <div class="card" id="adminCard" hidden>
        <div class="cardHead"><h3>Admin</h3><span class="chip dim">roles and plans</span></div>
        <div class="list" id="adminList"></div>
      </div>
      <div class="secHead"><h2>Fair play</h2><span class="chip lime">measured, not guessed</span></div>
      <div class="card">
        <h3>What this build measures</h3>
        <ul class="bul">
          <li>Every move you make is stored with the exact time you thought about it.</li>
          <li>After the game, Stockfish re-checks your moves: how often you played the engine's top choice, and how much each move cost in centipawns.</li>
          <li>Accuracy is estimated from those numbers, and compared with the level you say you are.</li>
          <li>Timing is checked for near-instant strong moves and for suspiciously uniform think times.</li>
          <li>All of it becomes one integrity report you can export as JSON.</li>
        </ul>
      </div>
      <div class="card">
        <h3>What it cannot do</h3>
        <p class="body">This build runs entirely in your browser. Anything in a browser can be modified: a determined cheater can edit the timings or fake the whole report. A browser-only build therefore cannot stop cheating, and the score here is a signal, not a verdict. Nobody is banned by it.</p>
      </div>
      <div class="card">
        <h3>What a real system needs</h3>
        <ul class="bul">
          <li>Games played and recorded on a server, so the move list and the clocks are not the player's to edit.</li>
          <li>Engine analysis run server-side, at a depth a phone cannot reach.</li>
          <li>Comparison with the player's own history, not just one game.</li>
          <li>Human review with an appeal, before any account is touched. That is the model Lichess uses with its open-source Irwin and Kaladin tools.</li>
        </ul>
      </div>
      <div class="card">
        <h3>In this build</h3>
        <p class="body">Each finished game gets a report with the numbers, the reasons and an integrity score from 0 to 100. You can export the game plus the report as JSON in a fixed shape, so a server can later replay the moves and recompute everything itself.</p>
      </div>
    </section>

    <section class="screen" data-screen="analysis">
      <div class="secHead"><button class="backBtn" id="analysisBack">&larr; Archive</button><span class="chip" id="analysisChip">analysis</span></div>
      <div class="card">
        <div class="cardHead"><h3 id="analysisTitle">Game</h3><span class="chip dim" id="analysisStatus">idle</span></div>
        <div class="boardWrap" id="analysisBoardWrap"><div class="board" id="analysisBoard"></div></div>
        <div class="btnRow three" style="margin-top:10px">
          <button class="btn" id="anStart">&laquo; Start</button>
          <button class="btn" id="anPrev">Back</button>
          <button class="btn" id="anNext">Forward</button>
        </div>
        <div class="anSummary" id="anSummary"></div>
        <div class="btnRow" style="margin-top:10px"><button class="btn primary wide" id="anRequest">Request analysis</button></div>
        <div class="authErr" id="anErr"></div>
      </div>
      <div class="card">
        <div class="cardHead"><h3>Moves</h3><span class="chip dim" id="anMoveCount">0</span></div>
        <div class="anMoves" id="anMoves"></div>
      </div>
    </section>

    <section class="screen" data-screen="report">
      <div class="secHead"><button class="backBtn" id="reportBack">&larr; Players</button><span class="chip" id="reportChip">report</span></div>
      <div id="reportBody"></div>
    </section>
  </main>

  <nav class="tabbar" id="tabbar">
    <button data-go="play" class="on"><span class="ico">&#9819;</span>Play</button>
    <button data-go="puzzles"><span class="ico">&#10022;</span>Puzzles</button>
    <button data-go="lessons"><span class="ico">&#9776;</span>Lessons</button>
    <button data-go="players"><span class="ico">&#9814;</span>Players</button>
    <button data-go="online"><span class="ico">&#9917;</span>Online</button>
    <button data-go="fair"><span class="ico">&#9737;</span>Fair play</button>
  </nav>
</div>
<div id="auth" class="auth" hidden>
  <div class="authCard">
    <div class="authBrand"><span class="bdot"></span>VECTORS<b>CHESS</b></div>
    <div class="authMotto">Think Deeper. Play Stronger.</div>
    <div id="authList"></div>
    <div id="authCreateBox">
      <div class="authLabel" id="authCreateLabel">Create a profile</div>
      <input id="authName" type="text" placeholder="Display name" autocomplete="off" maxlength="20">
      <input id="authPin" type="password" inputmode="numeric" placeholder="PIN (4-6 digits)" autocomplete="off" maxlength="6">
      <button class="btn primary wide" id="authCreate">Create profile</button>
      <div class="authErr" id="authErr"></div>
    </div>
    <div id="authSignBox" hidden>
      <div class="authLabel" id="authWho">Sign in</div>
      <input id="authPin2" type="password" inputmode="numeric" placeholder="PIN" autocomplete="off" maxlength="6">
      <button class="btn primary wide" id="authGo">Sign in</button>
      <button class="btn wide" id="authBack" style="margin-top:8px">Back</button>
      <div class="authErr" id="authErr2"></div>
    </div>
    <div class="storageWarn" id="authStorageWarn" hidden>Storage is blocked in this browser, so this profile lasts only for this session: it will not survive a reload. Open the app from the hosted link to keep an account.</div>
    <p class="authNote">This is a profile on this device only. It does not sync, cannot be used on another device, and is gone if you clear browser data. There is no password reset, because there is no server to reset it.</p>
    <button class="btn wide" id="authSkip">Play without a profile</button>
    <div class="guestNote" style="text-align:center">An account that follows you to another device lives in the Online tab: email and password, Google, or one-tap guest.</div>
  </div>
</div>
<div id="resultModal" class="modal" hidden>
  <div class="modalCard">
    <div class="modalKicker" id="rmKicker">Game over</div>
    <div class="modalResult" id="rmResult">WON</div>
    <div class="modalReason" id="rmReason">Checkmate</div>
    <div class="modalRating" id="rmRating"></div>
    <div class="btnRow two" style="margin-top:16px">
      <button class="btn" id="rmSecondary">New game</button>
      <button class="btn primary" id="rmPrimary">Analyse game</button>
    </div>
    <button class="btn wide" id="rmClose" style="margin-top:8px">Close</button>
  </div>
</div>
<div id="toast" class="toast" hidden></div>
<script type="text/plain" id="sf-src">${sf}</script>
<script>${chessjs}</script>
<script>${js}</script>
</body>
</html>`;

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
console.log('built dist/index.html', (html.length / 1024 / 1024).toFixed(2), 'MB');
