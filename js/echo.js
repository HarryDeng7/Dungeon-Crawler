(function () {
  "use strict";

  var TOTAL_ROUNDS = 8;
  var START_LENGTH = 3;
  var PENALTY_MS = 3000;

  var board = document.getElementById("echoBoard");
  var dots = document.getElementById("echoDots");
  var statusEl = document.getElementById("echoStatus");
  var roundEl = document.getElementById("echoRound");
  var timeEl = document.getElementById("echoTime");
  var topbarBest = document.getElementById("topbarBest");
  var startBest = document.getElementById("echoStartBest");
  var startScreen = document.getElementById("echoStartScreen");
  var endScreen = document.getElementById("echoEndScreen");
  var pauseScreen = document.getElementById("echoPauseScreen");
  var finalTime = document.getElementById("echoFinalTime");
  var endBest = document.getElementById("echoEndBest");
  var endMistakes = document.getElementById("echoEndMistakes");
  var endKicker = document.getElementById("echoEndKicker");
  var endTitle = document.getElementById("echoEndTitle");
  var newRecord = document.getElementById("echoNewRecord");
  var topbarBack = document.getElementById("topbarBack");
  var startButton = document.getElementById("echoStartButton");

  var state = {
    phase: "start",
    paused: false,
    round: 1,
    sequence: [],
    inputIndex: 0,
    stepIndex: -1,
    litIndex: -1,
    mode: "idle",
    modeTimer: 0,
    elapsed: 0,
    penalties: 0,
    mistakes: 0
  };
  var tiles = [];
  var lastTimeText = "";

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function buildBoard() {
    for (var index = 0; index < 16; index += 1) {
      var row = Math.floor(index / 4);
      var column = index % 4;
      var button = document.createElement("button");
      button.type = "button";
      button.className = "echo-tile";
      button.setAttribute("data-index", String(index));
      button.setAttribute("data-tone", String((row + column) % 4));
      button.setAttribute("aria-label", "Row " + (row + 1) + ", column " + (column + 1));
      button.disabled = true;
      board.appendChild(button);
      tiles.push(button);
    }
    for (var dotIndex = 0; dotIndex < TOTAL_ROUNDS; dotIndex += 1) {
      var dot = document.createElement("span");
      dot.className = "round-dot";
      dots.appendChild(dot);
    }
    for (var dot = 0; dot < dots.children.length; dot += 1) {
      dots.children[dot].className = "round-dot";
    }
  }

  function setStatus(text, variant) {
    statusEl.textContent = text;
    statusEl.className = "echo-status" + (variant ? " is-" + variant : "");
  }

  function clearLights() {
    tiles.forEach(function (tile) {
      tile.classList.remove("is-lit");
      tile.classList.remove("is-error");
    });
    state.litIndex = -1;
  }

  function lightTile(index) {
    clearLights();
    if (index >= 0) {
      state.litIndex = index;
      tiles[index].classList.add("is-lit");
      window.Arcade.sound.play("tile" + tiles[index].getAttribute("data-tone"));
    }
  }

  function pulseTile(index) {
    var tile = tiles[index];
    tile.classList.add("is-lit");
    window.Arcade.sound.play("tile" + tile.getAttribute("data-tone"));
    window.setTimeout(function () {
      tile.classList.remove("is-lit");
    }, 145);
  }

  function setTilesInteractive(interactive) {
    tiles.forEach(function (tile) {
      tile.disabled = !interactive;
    });
  }

  function updateRoundUi(finalClear) {
    roundEl.textContent = String(Math.min(state.round, TOTAL_ROUNDS));
    for (var i = 0; i < dots.children.length; i += 1) {
      dots.children[i].className = "round-dot";
      if (finalClear || i < state.round - 1) {
        dots.children[i].classList.add("is-complete");
      } else if (i === state.round - 1) {
        dots.children[i].classList.add("is-current");
      }
    }
  }

  function currentTimeMs() {
    return Math.round(state.elapsed * 1000 + state.penalties * PENALTY_MS);
  }

  function updateTime(force) {
    var text = window.Arcade.formatTime(currentTimeMs());
    if (force || text !== lastTimeText) {
      timeEl.textContent = text;
      lastTimeText = text;
    }
  }

  function refreshBests() {
    var best = window.Arcade.records.get().echo.best;
    topbarBest.textContent = best ? window.Arcade.formatTime(best) : "—";
    startBest.textContent = best ? window.Arcade.formatTime(best) : "—";
  }

  function randomTile(avoidLast) {
    var value = Math.floor(Math.random() * 16);
    if (avoidLast && avoidLast === value) value = (value + 5) % 16;
    return value;
  }

  function beginWatch() {
    state.mode = "watch";
    state.stepIndex = -1;
    state.modeTimer = 0.55;
    state.inputIndex = 0;
    clearLights();
    setTilesInteractive(false);
    setStatus("Watch " + state.sequence.length + " tiles.", "showing");
  }

  function beginInput() {
    state.mode = "input";
    state.modeTimer = 0;
    clearLights();
    setTilesInteractive(true);
    setStatus("Your turn. Repeat the pattern.", "you");
    if (tiles[0]) {
      try { tiles[0].focus({ preventScroll: true }); } catch (error) { tiles[0].focus(); }
    }
  }

  function beginRoundClear() {
    state.mode = "roundClear";
    state.modeTimer = 0.62;
    state.inputIndex = 0;
    setTilesInteractive(false);
    clearLights();
    setStatus("Round " + state.round + " clear.", "you");
    window.Arcade.sound.play("pickup");
  }

  function beginWrong(index) {
    state.mode = "wrong";
    state.modeTimer = 0.95;
    state.mistakes += 1;
    state.penalties += 1;
    setTilesInteractive(false);
    clearLights();
    tiles[index].classList.add("is-error");
    setStatus("Not quite. +3 seconds.", "wrong");
    updateTime(true);
    window.Arcade.sound.play("wrong");
    window.Arcade.vibrate([35, 35, 60]);
  }

  function finishRun() {
    state.phase = "ended";
    state.mode = "won";
    state.paused = false;
    setTilesInteractive(false);
    clearLights();
    setStatus("Grid complete.", "you");
    updateRoundUi(true);
    var total = currentTimeMs();
    var result = window.Arcade.records.setEchoBest(total);
    endScreen.hidden = false;
    pauseScreen.hidden = true;
    finalTime.textContent = window.Arcade.formatTime(total);
    endBest.textContent = window.Arcade.formatTime(result.records.echo.best);
    endMistakes.textContent = String(state.mistakes);
    newRecord.hidden = !result.isNew;
    if (result.isNew) {
      endKicker.textContent = "New personal best";
      endTitle.textContent = "A clean echo.";
      window.Arcade.sound.play("victory");
      window.Arcade.confetti(endScreen, ["#9c7bf5", "#ffc947", "#35cdbb", "#ff6f61", "#fff8eb"]);
      window.Arcade.vibrate([30, 40, 30, 40, 80]);
    } else {
      endKicker.textContent = "All eight rounds";
      endTitle.textContent = "Pattern complete.";
      window.Arcade.sound.play("victory");
    }
    refreshBests();
  }

  function nextRound() {
    if (state.round >= TOTAL_ROUNDS) {
      finishRun();
      return;
    }
    state.round += 1;
    state.sequence.push(randomTile(state.sequence[state.sequence.length - 1]));
    state.inputIndex = 0;
    updateRoundUi(false);
    updateTime(true);
    beginWatch();
  }

  function startRun() {
    state.phase = "running";
    state.paused = false;
    state.round = 1;
    state.sequence = [];
    for (var i = 0; i < START_LENGTH; i += 1) {
      state.sequence.push(randomTile(state.sequence[state.sequence.length - 1]));
    }
    state.inputIndex = 0;
    state.elapsed = 0;
    state.penalties = 0;
    state.mistakes = 0;
    lastTimeText = "";
    state.mode = "idle";
    state.modeTimer = 0;
    clearLights();
    startScreen.hidden = true;
    endScreen.hidden = true;
    pauseScreen.hidden = true;
    newRecord.hidden = true;
    state.mode = "startDelay";
    state.modeTimer = 0.42;
    updateRoundUi(false);
    updateTime(true);
    setStatus("Get ready.", "showing");
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    window.Arcade.sound.play("start");
  }

  function pauseGame() {
    if (state.phase !== "running" || state.paused) return;
    state.paused = true;
    pauseScreen.hidden = false;
    setTilesInteractive(false);
  }

  function resumeGame() {
    if (state.phase !== "running" || !state.paused) return;
    state.paused = false;
    pauseScreen.hidden = true;
    setTilesInteractive(state.mode === "input");
  }

  function showStart() {
    state.phase = "start";
    state.paused = false;
    startScreen.hidden = false;
    endScreen.hidden = true;
    pauseScreen.hidden = true;
    setTilesInteractive(false);
    clearLights();
    setStatus("Watch the pattern.", "");
    refreshBests();
  }

  function update(dt) {
    if (state.mode === "startDelay") {
      state.modeTimer -= dt;
      if (state.modeTimer <= 0) beginWatch();
      return;
    }

    state.elapsed += dt;
    updateTime(false);

    if (state.mode === "watch") {
      state.modeTimer -= dt;
      if (state.modeTimer <= 0) {
        if (state.litIndex >= 0) {
          clearLights();
          state.modeTimer = 0.14;
        } else {
          state.stepIndex += 1;
          if (state.stepIndex >= state.sequence.length) {
            beginInput();
          } else {
            lightTile(state.sequence[state.stepIndex]);
            state.modeTimer = 0.52;
          }
        }
      }
    } else if (state.mode === "roundClear") {
      state.modeTimer -= dt;
      if (state.modeTimer <= 0) nextRound();
    } else if (state.mode === "wrong") {
      state.modeTimer -= dt;
      if (state.modeTimer <= 0) {
        clearLights();
        state.inputIndex = 0;
        beginWatch();
      }
    }
  }

  board.addEventListener("click", function (event) {
    var tile = event.target.closest ? event.target.closest(".echo-tile") : null;
    if (!tile) return;
    if (state.phase !== "running" || state.paused || state.mode !== "input") return;
    var index = Number(tile.getAttribute("data-index"));
    pulseTile(index);
    if (index === state.sequence[state.inputIndex]) {
      state.inputIndex += 1;
      if (state.inputIndex >= state.sequence.length) {
        beginRoundClear();
      }
    } else {
      beginWrong(index);
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.code === "KeyP" || event.code === "Escape") {
      if (state.phase === "running") {
        event.preventDefault();
        if (state.paused) resumeGame();
        else pauseGame();
      }
      return;
    }
    if (state.phase !== "running" || state.paused || state.mode !== "input") return;
    var keyMap = {
      ArrowUp: [0, -1], KeyW: [0, -1],
      ArrowDown: [0, 1], KeyS: [0, 1],
      ArrowLeft: [-1, 0], KeyA: [-1, 0],
      ArrowRight: [1, 0], KeyD: [1, 0]
    };
    var move = keyMap[event.code];
    if (!move) return;
    event.preventDefault();
    var active = document.activeElement;
    var current = active && active.classList && active.classList.contains("echo-tile")
      ? Number(active.getAttribute("data-index"))
      : 0;
    var row = clamp(Math.floor(current / 4) + move[1], 0, 3);
    var column = clamp((current % 4) + move[0], 0, 3);
    var next = row * 4 + column;
    tiles[next].focus({ preventScroll: true });
  });

  window.addEventListener("blur", function () {
    /* Focus loss should not advance the sequence. */
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state.phase === "running" && !state.paused) pauseGame();
  });

  startButton.addEventListener("click", startRun);
  document.getElementById("echoRetry").addEventListener("click", startRun);
  document.getElementById("echoPauseButton").addEventListener("click", pauseGame);
  document.getElementById("echoResume").addEventListener("click", resumeGame);
  document.getElementById("echoRestart").addEventListener("click", startRun);
  topbarBack.addEventListener("click", function (event) {
    if (state.phase === "running") {
      event.preventDefault();
      pauseGame();
    }
  });

  var lastFrame = performance.now();
  function loop(timestamp) {
    var delta = (timestamp - lastFrame) / 1000;
    lastFrame = timestamp;
    var dt = clamp(delta, 0, 0.045);
    if (state.phase === "running" && !state.paused) update(dt);
    window.requestAnimationFrame(loop);
  }

  buildBoard();
  updateRoundUi(false);
  updateTime(true);
  showStart();
  window.requestAnimationFrame(loop);
})();
