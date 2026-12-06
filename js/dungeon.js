(function () {
  "use strict";

  var WORLD = { w: 1280, h: 1200, left: 52, right: 1228, top: 52, bottom: 1148 };
  var SPAWN = { x: 640, y: 1045 };
  var PORTAL_POS = { x: 640, y: 555 };
  var DIFFICULTIES = {
    easy: {
      label: "Easy",
      hearts: 6,
      bossHp: 34,
      bossSpeed: 62,
      bossCooldown: 1.95,
      bullets: 5,
      playerSpeed: 240,
      enemyScale: 0.9
    },
    normal: {
      label: "Normal",
      hearts: 5,
      bossHp: 46,
      bossSpeed: 86,
      bossCooldown: 1.35,
      bullets: 7,
      playerSpeed: 232,
      enemyScale: 1
    },
    hard: {
      label: "Hard",
      hearts: 4,
      bossHp: 60,
      bossSpeed: 108,
      bossCooldown: 0.88,
      bullets: 9,
      playerSpeed: 226,
      enemyScale: 1.1
    }
  };
  var FLOOR_ACCENTS = ["#35cdbb", "#6fa3ff", "#ffc947"];
  var MOVE_KEYS = {
    ArrowUp: "up", KeyW: "up",
    ArrowDown: "down", KeyS: "down",
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right"
  };

  var canvas = document.getElementById("dungeonCanvas");
  var stage = document.getElementById("dungeonStage");
  var startScreen = document.getElementById("startScreen");
  var endScreen = document.getElementById("endScreen");
  var pauseScreen = document.getElementById("pauseScreen");
  var hud = document.getElementById("dungeonHud");
  var touchControls = document.getElementById("touchControls");
  var desktopHint = document.getElementById("desktopHint");
  var heartsEl = document.getElementById("dungeonHearts");
  var floorEl = document.getElementById("dungeonFloor");
  var timerEl = document.getElementById("dungeonTimer");
  var topbarBest = document.getElementById("topbarBest");
  var bossHud = document.getElementById("bossHud");
  var bossBar = document.getElementById("bossBar");
  var bossBarFill = document.getElementById("bossBarFill");
  var bossHpText = document.getElementById("bossHpText");
  var banner = document.getElementById("dungeonBanner");
  var bannerTitle = document.getElementById("bannerTitle");
  var bannerSub = document.getElementById("bannerSub");
  var startRunButton = document.getElementById("startRunButton");
  var difficultyButtons = Array.prototype.slice.call(document.querySelectorAll("[data-difficulty]"));
  var endKicker = document.getElementById("endKicker");
  var endTitle = document.getElementById("endTitle");
  var endDescription = document.getElementById("endDescription");
  var endTime = document.getElementById("endTime");
  var endTimeLabel = document.getElementById("endTimeLabel");
  var endDifficulty = document.getElementById("endDifficulty");
  var endFloors = document.getElementById("endFloors");
  var endBoss = document.getElementById("endBoss");
  var newRecordBadge = document.getElementById("newRecordBadge");
  var topbarBack = document.getElementById("topbarBack");
  var joystick = document.getElementById("joystick");
  var joystickKnob = document.getElementById("joystickKnob");
  var attackButton = document.getElementById("attackButton");

  var view = { w: 1, h: 1, dpr: 1, scale: 1, ctx: canvas.getContext("2d") };
  var selectedDifficulty = "normal";
  var lastTimerText = "";
  var bannerTimeout = null;
  var joystickPointer = null;
  var joystickRadius = 1;
  var state = {
    screen: "start",
    paused: false,
    difficulty: "normal",
    floor: 1,
    runTime: 0,
    floorsCleared: 0,
    player: null,
    enemies: [],
    boss: null,
    projectiles: [],
    particles: [],
    slashes: [],
    obstacles: [],
    torches: [],
    portal: null,
    portalDelay: -1,
    bossDefeated: false,
    camera: { x: WORLD.w / 2, y: WORLD.h / 2 },
    background: null,
    shake: 0,
    hurtFlash: 0
  };
  var input = {
    keys: { up: false, down: false, left: false, right: false },
    joystick: { x: 0, y: 0, active: false },
    attackHeld: false
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function distance(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function angleDistance(a, b) {
    var diff = (a - b + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    return Math.abs(diff);
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function resizeCanvas() {
    var fitted = window.Arcade.fitCanvas(canvas);
    view.w = fitted.width;
    view.h = fitted.height;
    view.dpr = fitted.dpr;
    view.ctx = fitted.ctx;
    view.scale = clamp(Math.min(view.w / 600, view.h / 520), 0.52, 1.1);
    if (state.screen === "running" && state.player) {
      snapCamera();
    } else {
      clampCamera(true);
    }
  }

  function clampCamera(centerFallback) {
    var halfW = view.w / (2 * view.scale);
    var halfH = view.h / (2 * view.scale);
    if (halfW * 2 >= WORLD.w) {
      state.camera.x = WORLD.w / 2;
    } else {
      state.camera.x = clamp(state.camera.x, halfW, WORLD.w - halfW);
    }
    if (halfH * 2 >= WORLD.h) {
      state.camera.y = WORLD.h / 2;
    } else {
      state.camera.y = clamp(state.camera.y, halfH, WORLD.h - halfH);
    }
    if (centerFallback) {
      state.camera.x = WORLD.w / 2;
      state.camera.y = WORLD.h / 2;
    }
  }

  function snapCamera() {
    if (!state.player) return;
    var halfW = view.w / (2 * view.scale);
    var halfH = view.h / (2 * view.scale);
    state.camera.x = halfW * 2 >= WORLD.w ? WORLD.w / 2 : clamp(state.player.x, halfW, WORLD.w - halfW);
    state.camera.y = halfH * 2 >= WORLD.h ? WORLD.h / 2 : clamp(state.player.y, halfH, WORLD.h - halfH);
  }

  function updateCamera(dt) {
    if (!state.player) return;
    var halfW = view.w / (2 * view.scale);
    var halfH = view.h / (2 * view.scale);
    var targetX = halfW * 2 >= WORLD.w ? WORLD.w / 2 : clamp(state.player.x, halfW, WORLD.w - halfW);
    var targetY = halfH * 2 >= WORLD.h ? WORLD.h / 2 : clamp(state.player.y, halfH, WORLD.h - halfH);
    var follow = 1 - Math.pow(0.0007, dt);
    state.camera.x += (targetX - state.camera.x) * follow;
    state.camera.y += (targetY - state.camera.y) * follow;
  }

  function buildFloorBackground() {
    var background = document.createElement("canvas");
    background.width = WORLD.w;
    background.height = WORLD.h;
    var g = background.getContext("2d");
    var accent = FLOOR_ACCENTS[state.floor - 1];
    var random = mulberry32(137 + state.floor * 911);

    g.fillStyle = "#071022";
    g.fillRect(0, 0, WORLD.w, WORLD.h);

    var floorGradient = g.createLinearGradient(0, 0, 0, WORLD.h);
    floorGradient.addColorStop(0, "#1b315b");
    floorGradient.addColorStop(0.5, "#15264a");
    floorGradient.addColorStop(1, "#101e3c");
    g.fillStyle = floorGradient;
    g.fillRect(WORLD.left, WORLD.top, WORLD.right - WORLD.left, WORLD.bottom - WORLD.top);

    for (var y = WORLD.top; y < WORLD.bottom; y += 72) {
      for (var x = WORLD.left; x < WORLD.right; x += 72) {
        var alternate = ((x / 72) + (y / 72)) % 2 === 0;
        g.fillStyle = alternate ? "rgba(255,248,235,0.018)" : "rgba(4,10,24,0.07)";
        g.fillRect(x, y, 72, 72);
      }
    }

    g.strokeStyle = "rgba(126,164,228,0.08)";
    g.lineWidth = 1;
    for (var lineX = WORLD.left; lineX <= WORLD.right; lineX += 72) {
      g.beginPath();
      g.moveTo(lineX, WORLD.top);
      g.lineTo(lineX, WORLD.bottom);
      g.stroke();
    }
    for (var lineY = WORLD.top; lineY <= WORLD.bottom; lineY += 72) {
      g.beginPath();
      g.moveTo(WORLD.left, lineY);
      g.lineTo(WORLD.right, lineY);
      g.stroke();
    }

    g.save();
    g.translate(WORLD.w / 2, WORLD.h / 2 - 30);
    g.fillStyle = "rgba(255,248,235,0.025)";
    g.font = "900 330px Trebuchet MS, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(state.floor), 0, 0);
    g.restore();

    g.strokeStyle = "rgba(" + (state.floor === 1 ? "53,205,187" : state.floor === 2 ? "111,163,255" : "255,201,71") + ",0.12)";
    g.lineWidth = 2;
    for (var rune = 0; rune < 14; rune += 1) {
      var rx = WORLD.left + 90 + random() * (WORLD.right - WORLD.left - 180);
      var ry = WORLD.top + 110 + random() * (WORLD.bottom - WORLD.top - 220);
      var size = 7 + random() * 15;
      g.save();
      g.translate(rx, ry);
      g.rotate(random() * Math.PI);
      g.beginPath();
      g.moveTo(-size, 0);
      g.lineTo(0, -size);
      g.lineTo(size, 0);
      g.lineTo(0, size);
      g.closePath();
      g.stroke();
      g.restore();
    }

    g.fillStyle = "#0a142a";
    g.fillRect(0, 0, WORLD.w, WORLD.top);
    g.fillRect(0, WORLD.bottom, WORLD.w, WORLD.h - WORLD.bottom);
    g.fillRect(0, 0, WORLD.left, WORLD.h);
    g.fillRect(WORLD.right, 0, WORLD.w - WORLD.right, WORLD.h);

    g.fillStyle = "#1d3259";
    g.fillRect(0, 0, WORLD.w, 18);
    g.fillRect(0, WORLD.h - 18, WORLD.w, 18);
    g.fillRect(0, 0, 18, WORLD.h);
    g.fillRect(WORLD.w - 18, 0, 18, WORLD.h);
    g.fillStyle = "rgba(255,248,235,0.09)";
    g.fillRect(WORLD.left - 5, WORLD.top - 5, WORLD.right - WORLD.left + 10, 5);
    g.fillRect(WORLD.left - 5, WORLD.bottom, WORLD.right - WORLD.left + 10, 5);
    g.fillRect(WORLD.left - 5, WORLD.top, 5, WORLD.bottom - WORLD.top);
    g.fillRect(WORLD.right, WORLD.top, 5, WORLD.bottom - WORLD.top);

    g.strokeStyle = "rgba(122,157,217,0.2)";
    g.lineWidth = 2;
    g.strokeRect(WORLD.left, WORLD.top, WORLD.right - WORLD.left, WORLD.bottom - WORLD.top);

    for (var seamX = 72; seamX < WORLD.w; seamX += 96) {
      g.strokeStyle = "rgba(255,248,235,0.035)";
      g.beginPath();
      g.moveTo(seamX, 0);
      g.lineTo(seamX, 18);
      g.moveTo(seamX, WORLD.h - 18);
      g.lineTo(seamX, WORLD.h);
      g.stroke();
    }

    state.obstacles.forEach(function (obstacle) {
      g.fillStyle = "rgba(2,8,20,0.34)";
      roundRectPath(g, obstacle.x + 7, obstacle.y + 11, obstacle.w, obstacle.h, 14);
      g.fill();

      var blockGradient = g.createLinearGradient(obstacle.x, obstacle.y, obstacle.x, obstacle.y + obstacle.h);
      blockGradient.addColorStop(0, "#385c94");
      blockGradient.addColorStop(1, "#223c6b");
      g.fillStyle = blockGradient;
      roundRectPath(g, obstacle.x, obstacle.y, obstacle.w, obstacle.h, 13);
      g.fill();
      g.strokeStyle = "#0a142a";
      g.lineWidth = 3;
      g.stroke();

      g.strokeStyle = "rgba(255,248,235,0.17)";
      g.lineWidth = 2;
      roundRectPath(g, obstacle.x + 6, obstacle.y + 6, obstacle.w - 12, obstacle.h - 12, 9);
      g.stroke();

      g.strokeStyle = accent;
      g.globalAlpha = 0.42;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(obstacle.x + obstacle.w * 0.3, obstacle.y + obstacle.h * 0.5);
      g.lineTo(obstacle.x + obstacle.w * 0.5, obstacle.y + obstacle.h * 0.28);
      g.lineTo(obstacle.x + obstacle.w * 0.7, obstacle.y + obstacle.h * 0.5);
      g.lineTo(obstacle.x + obstacle.w * 0.5, obstacle.y + obstacle.h * 0.72);
      g.closePath();
      g.stroke();
      g.globalAlpha = 1;
    });

    state.background = background;
  }

  function floorLayout(floor) {
    if (floor === 1) {
      return [
        { x: 300, y: 785, w: 92, h: 92 },
        { x: 888, y: 785, w: 92, h: 92 },
        { x: 470, y: 600, w: 88, h: 88 },
        { x: 722, y: 600, w: 88, h: 88 }
      ];
    }
    if (floor === 2) {
      return [
        { x: 190, y: 760, w: 160, h: 64 },
        { x: 930, y: 760, w: 160, h: 64 },
        { x: 560, y: 650, w: 160, h: 58 },
        { x: 200, y: 480, w: 62, h: 142 },
        { x: 1018, y: 480, w: 62, h: 142 }
      ];
    }
    return [
      { x: 255, y: 390, w: 94, h: 76 },
      { x: 931, y: 390, w: 94, h: 76 },
      { x: 255, y: 885, w: 94, h: 76 },
      { x: 931, y: 885, w: 94, h: 76 },
      { x: 585, y: 840, w: 110, h: 56 }
    ];
  }

  function spawnPoints() {
    return [
      { x: 260, y: 300 }, { x: 1020, y: 300 }, { x: 370, y: 520 },
      { x: 910, y: 520 }, { x: 640, y: 280 }, { x: 185, y: 960 },
      { x: 1095, y: 960 }, { x: 640, y: 720 }, { x: 430, y: 310 },
      { x: 850, y: 310 }, { x: 120, y: 650 }, { x: 1160, y: 650 }
    ];
  }

  function circleHitsObstacle(x, y, radius) {
    if (x - radius < WORLD.left || x + radius > WORLD.right || y - radius < WORLD.top || y + radius > WORLD.bottom) {
      return true;
    }
    for (var i = 0; i < state.obstacles.length; i += 1) {
      var o = state.obstacles[i];
      var nx = clamp(x, o.x, o.x + o.w);
      var ny = clamp(y, o.y, o.y + o.h);
      if ((x - nx) * (x - nx) + (y - ny) * (y - ny) < radius * radius) return true;
    }
    return false;
  }

  function pointHitsObstacle(x, y, radius) {
    for (var i = 0; i < state.obstacles.length; i += 1) {
      var o = state.obstacles[i];
      var nx = clamp(x, o.x, o.x + o.w);
      var ny = clamp(y, o.y, o.y + o.h);
      if ((x - nx) * (x - nx) + (y - ny) * (y - ny) < radius * radius) return true;
    }
    return false;
  }

  function moveEntity(entity, dx, dy) {
    var nextX = clamp(entity.x + dx, WORLD.left + entity.r, WORLD.right - entity.r);
    if (!circleHitsObstacle(nextX, entity.y, entity.r)) entity.x = nextX;
    var nextY = clamp(entity.y + dy, WORLD.top + entity.r, WORLD.bottom - entity.r);
    if (!circleHitsObstacle(entity.x, nextY, entity.r)) entity.y = nextY;
  }

  function createPlayer() {
    var diff = DIFFICULTIES[state.difficulty];
    return {
      x: SPAWN.x,
      y: SPAWN.y,
      r: 17,
      hp: diff.hearts,
      maxHp: diff.hearts,
      speed: diff.playerSpeed,
      faceX: 0,
      faceY: -1,
      attackCooldown: 0,
      attackAnim: 0,
      invuln: 0.9,
      knockX: 0,
      knockY: 0,
      moving: false,
      stepTimer: 0
    };
  }

  function createEnemy(type, x, y) {
    var diff = DIFFICULTIES[state.difficulty];
    var isBrute = type === "brute";
    return {
      type: type,
      x: x,
      y: y,
      r: isBrute ? 25 : 16,
      hp: isBrute ? 4 : 2,
      maxHp: isBrute ? 4 : 2,
      speed: (isBrute ? 54 : 78) * diff.enemyScale,
      flash: 0,
      knockX: 0,
      knockY: 0,
      bob: Math.random() * Math.PI * 2,
      spawn: 0.5,
      dead: false,
      contactCooldown: 0
    };
  }

  function createBoss() {
    var diff = DIFFICULTIES[state.difficulty];
    return {
      x: 640,
      y: 420,
      r: 54,
      hp: diff.bossHp,
      maxHp: diff.bossHp,
      speed: diff.bossSpeed,
      baseCooldown: diff.bossCooldown,
      cooldown: 0.3,
      mode: "dormant",
      timer: 0,
      phase: 1,
      action: null,
      lastAction: "",
      aim: { x: 0, y: 1 },
      flash: 0,
      bob: 0,
      trailTimer: 0,
      dead: false
    };
  }

  function findEnemySpawn(radius) {
    var spots = spawnPoints();
    var start = Math.floor(Math.random() * spots.length);
    for (var attempt = 0; attempt < 30; attempt += 1) {
      var spot = spots[(start + attempt) % spots.length];
      var x = clamp(spot.x + (Math.random() - 0.5) * 110, WORLD.left + radius + 20, WORLD.right - radius - 20);
      var y = clamp(spot.y + (Math.random() - 0.5) * 110, WORLD.top + radius + 20, WORLD.bottom - radius - 20);
      if (!circleHitsObstacle(x, y, radius) && distance(x, y, SPAWN.x, SPAWN.y) > 270) {
        return { x: x, y: y };
      }
    }
    return { x: 640, y: 330 };
  }

  function spawnFloorEnemies(floor) {
    if (floor === 1) {
      for (var i = 0; i < 5; i += 1) {
        var p1 = findEnemySpawn(16);
        state.enemies.push(createEnemy("wisp", p1.x, p1.y));
      }
    } else if (floor === 2) {
      for (var j = 0; j < 6; j += 1) {
        var p2 = findEnemySpawn(16);
        state.enemies.push(createEnemy("wisp", p2.x, p2.y));
      }
      for (var k = 0; k < 2; k += 1) {
        var p3 = findEnemySpawn(25);
        state.enemies.push(createEnemy("brute", p3.x, p3.y));
      }
    } else {
      state.boss = createBoss();
    }
  }

  function setupFloor(floor, keepHealth) {
    state.floor = floor;
    state.obstacles = floorLayout(floor);
    state.torches = [
      { x: 57, y: 260 }, { x: 1223, y: 260 },
      { x: 57, y: 620 }, { x: 1223, y: 620 },
      { x: 57, y: 970 }, { x: 1223, y: 970 }
    ];
    state.enemies = [];
    state.boss = null;
    state.projectiles = [];
    state.particles = [];
    state.slashes = [];
    state.portal = null;
    state.portalDelay = -1;
    state.bossDefeated = false;
    buildFloorBackground();
    if (state.player) {
      if (!keepHealth) state.player.hp = state.player.maxHp;
      state.player.x = SPAWN.x;
      state.player.y = SPAWN.y;
      state.player.faceX = 0;
      state.player.faceY = -1;
      state.player.invuln = 0.9;
      state.player.attackCooldown = 0;
      state.player.knockX = 0;
      state.player.knockY = 0;
    }
    spawnFloorEnemies(floor);
    bossHud.hidden = true;
    floorEl.textContent = floor + " / 3";
    renderHearts();
  }

  function startRun() {
    state.difficulty = selectedDifficulty;
    state.runTime = 0;
    state.floorsCleared = 0;
    state.paused = false;
    state.shake = 0;
    state.hurtFlash = 0;
    state.screen = "running";
    state.player = createPlayer();
    setupFloor(1, false);
    startScreen.hidden = true;
    endScreen.hidden = true;
    pauseScreen.hidden = true;
    hud.hidden = false;
    touchControls.hidden = false;
    desktopHint.hidden = !window.matchMedia("(pointer: fine)").matches || window.innerWidth <= 760;
    bossHud.hidden = true;
    newRecordBadge.hidden = true;
    input.keys.up = input.keys.down = input.keys.left = input.keys.right = false;
    input.joystick.x = 0;
    input.joystick.y = 0;
    input.joystick.active = false;
    input.attackHeld = false;
    joystickKnob.style.transform = "translate(-50%, -50%)";
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    snapCamera();
    showBanner("Floor 1", "Clear the room");
    updateTimer(0, true);
    window.Arcade.sound.play("start");
  }

  function showStartScreen() {
    state.screen = "start";
    state.paused = false;
    state.player = createPlayer();
    state.floor = 1;
    state.obstacles = floorLayout(1);
    state.enemies = [];
    state.boss = null;
    state.projectiles = [];
    state.particles = [];
    state.slashes = [];
    state.portal = null;
    state.torches = [
      { x: 57, y: 260 }, { x: 1223, y: 260 },
      { x: 57, y: 620 }, { x: 1223, y: 620 },
      { x: 57, y: 970 }, { x: 1223, y: 970 }
    ];
    buildFloorBackground();
    state.camera.x = WORLD.w / 2;
    state.camera.y = WORLD.h / 2;
    startScreen.hidden = false;
    endScreen.hidden = true;
    pauseScreen.hidden = true;
    hud.hidden = true;
    touchControls.hidden = true;
    desktopHint.hidden = true;
    banner.classList.remove("is-visible");
    bossHud.hidden = true;
    input.attackHeld = false;
    refreshBests();
    renderHearts();
  }

  function refreshBests() {
    var records = window.Arcade.records.get();
    difficultyButtons.forEach(function (button) {
      var diff = button.getAttribute("data-difficulty");
      var best = button.querySelector('[data-best-difficulty="' + diff + '"]');
      if (best) best.textContent = records.dungeon[diff] ? window.Arcade.formatTime(records.dungeon[diff]) : "—";
      button.setAttribute("aria-pressed", String(diff === selectedDifficulty));
    });
    topbarBest.textContent = records.dungeon[selectedDifficulty]
      ? window.Arcade.formatTime(records.dungeon[selectedDifficulty])
      : "—";
  }

  function selectDifficulty(difficulty) {
    if (!DIFFICULTIES[difficulty]) return;
    selectedDifficulty = difficulty;
    refreshBests();
  }

  function showBanner(title, sub) {
    bannerTitle.textContent = title;
    bannerSub.textContent = sub;
    banner.classList.remove("is-visible");
    void banner.offsetWidth;
    banner.classList.add("is-visible");
    if (bannerTimeout) window.clearTimeout(bannerTimeout);
    bannerTimeout = window.setTimeout(function () {
      banner.classList.remove("is-visible");
    }, 2350);
  }

  function renderHearts() {
    if (!state.player) return;
    var html = "";
    for (var i = 0; i < state.player.maxHp; i += 1) {
      html += '<span class="heart' + (i < state.player.hp ? "" : " is-empty") + '" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#icon-heart"></use></svg></span>';
    }
    heartsEl.innerHTML = html;
    heartsEl.parentElement.setAttribute("aria-label", "Health " + state.player.hp + " of " + state.player.maxHp);
  }

  function updateTimer(dt, force) {
    if (state.screen === "running" && !state.paused) state.runTime += dt;
    var text = window.Arcade.formatTime(state.runTime * 1000);
    if (force || text !== lastTimerText) {
      timerEl.textContent = text;
      lastTimerText = text;
    }
  }

  function showEnd(win, newRecord) {
    state.screen = "ended";
    state.paused = false;
    hud.hidden = true;
    touchControls.hidden = true;
    desktopHint.hidden = true;
    pauseScreen.hidden = true;
    endScreen.hidden = false;
    endTime.textContent = window.Arcade.formatTime(state.runTime * 1000);
    endDifficulty.textContent = DIFFICULTIES[state.difficulty].label;
    endFloors.textContent = state.floorsCleared + " / 3";
    var bossPercent = state.boss ? Math.max(0, Math.round((state.boss.hp / state.boss.maxHp) * 100)) : null;
    endBoss.textContent = win ? "0%" : (bossPercent === null ? "Not met" : bossPercent + "%");
    newRecordBadge.hidden = !newRecord;
    if (win) {
      endKicker.textContent = "Vault cleared";
      endTitle.textContent = "You made it out.";
      endDescription.textContent = "All three floors are clear and the Lantern Warden has gone quiet. The clock stopped when you stepped into the gate.";
      endTimeLabel.textContent = "Your clear time";
      window.Arcade.sound.play("victory");
      window.Arcade.vibrate([30, 40, 30, 40, 80]);
      window.Arcade.confetti(endScreen, ["#ffc947", "#ff6f61", "#35cdbb", "#5b8def", "#fff8eb"]);
    } else {
      endKicker.textContent = "Run over";
      endTitle.textContent = "The vault won this time.";
      endDescription.textContent = "Take the stick, grab the strike button, and give it another go. A slower boss difficulty is always ready below.";
      endTimeLabel.textContent = "Run time";
      window.Arcade.sound.play("lose");
      window.Arcade.vibrate([60, 50, 120]);
    }
    refreshBests();
  }

  function winRun() {
    state.floorsCleared = 3;
    var result = window.Arcade.records.setDungeonBest(state.difficulty, state.runTime * 1000);
    showEnd(true, result.isNew);
  }

  function loseRun() {
    if (state.screen !== "running") return;
    showEnd(false, false);
  }

  function hurtPlayer(amount, sourceX, sourceY) {
    var player = state.player;
    if (!player || state.screen !== "running" || state.paused || player.invuln > 0) return;
    player.hp = Math.max(0, player.hp - amount);
    player.invuln = 1.15;
    state.shake = Math.max(state.shake, 12);
    state.hurtFlash = 0.38;
    var dx = player.x - sourceX;
    var dy = player.y - sourceY;
    var length = Math.hypot(dx, dy) || 1;
    player.knockX = (dx / length) * 250;
    player.knockY = (dy / length) * 250;
    addParticles(player.x, player.y, 12, ["#ff6f61", "#fff8eb", "#ffc947"], 170, 0.48);
    window.Arcade.sound.play("hurt");
    window.Arcade.vibrate(45);
    renderHearts();
    if (player.hp <= 0) loseRun();
  }

  function healPlayer(amount) {
    if (!state.player) return;
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + amount);
    renderHearts();
  }

  function addParticles(x, y, count, colors, speed, life, options) {
    var opts = options || {};
    for (var i = 0; i < count; i += 1) {
      if (state.particles.length > 280) break;
      var angle = Math.random() * Math.PI * 2;
      var velocity = (0.35 + Math.random() * 0.65) * (speed || 100);
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life: (life || 0.55) * (0.6 + Math.random() * 0.7),
        max: life || 0.55,
        size: 2 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        gravity: opts.gravity || 0,
        drag: opts.drag === undefined ? 3 : opts.drag,
        shape: opts.shape || "circle"
      });
    }
  }

  function addSlash(x, y, angle) {
    state.slashes.push({ x: x, y: y, angle: angle, life: 0.2, max: 0.2 });
  }

  function findAutoAim() {
    var player = state.player;
    var closest = null;
    var closestDist = 160;
    state.enemies.forEach(function (enemy) {
      if (enemy.dead) return;
      var d = distance(player.x, player.y, enemy.x, enemy.y);
      if (d < closestDist) {
        closestDist = d;
        closest = { x: enemy.x, y: enemy.y };
      }
    });
    if (state.boss && !state.boss.dead && state.boss.mode !== "dormant") {
      var bossDist = distance(player.x, player.y, state.boss.x, state.boss.y);
      if (bossDist < 190 && bossDist < closestDist + 45) {
        closest = { x: state.boss.x, y: state.boss.y };
      }
    }
    return closest;
  }

  function attemptAttack() {
    var player = state.player;
    if (!player || state.screen !== "running" || state.paused || player.attackCooldown > 0) return;
    var autoTarget = findAutoAim();
    if (autoTarget) {
      var adx = autoTarget.x - player.x;
      var ady = autoTarget.y - player.y;
      var alen = Math.hypot(adx, ady) || 1;
      player.faceX = adx / alen;
      player.faceY = ady / alen;
    }
    var angle = Math.atan2(player.faceY, player.faceX);
    player.attackCooldown = 0.34;
    player.attackAnim = 0.2;
    addSlash(player.x, player.y, angle);
    window.Arcade.sound.play("attack");
    var hitSomething = false;
    var reach = 88;

    state.enemies.slice().forEach(function (enemy) {
      if (enemy.dead) return;
      var dx = enemy.x - player.x;
      var dy = enemy.y - player.y;
      var dist = Math.hypot(dx, dy);
      if (dist > reach + enemy.r) return;
      var enemyAngle = Math.atan2(dy, dx);
      if (angleDistance(enemyAngle, angle) > 1.08) return;
      enemy.hp -= 1;
      enemy.flash = 0.13;
      var push = 190 / (dist || 1);
      enemy.knockX = dx * push;
      enemy.knockY = dy * push;
      hitSomething = true;
      addParticles(enemy.x, enemy.y, 7, enemy.type === "brute" ? ["#ff8e7b", "#fff8eb"] : ["#7af5e6", "#fff8eb"], 150, 0.4);
      if (enemy.hp <= 0) {
        enemy.dead = true;
        addParticles(enemy.x, enemy.y, 16, enemy.type === "brute" ? ["#ff6f61", "#ffc947", "#fff8eb"] : ["#35cdbb", "#b8f5ee", "#fff8eb"], 220, 0.7);
        window.Arcade.sound.play("pickup");
      }
    });

    var boss = state.boss;
    if (boss && !boss.dead) {
      var bdx = boss.x - player.x;
      var bdy = boss.y - player.y;
      var bossDist = Math.hypot(bdx, bdy);
      if (bossDist <= reach + boss.r && angleDistance(Math.atan2(bdy, bdx), angle) <= 1.02) {
        damageBoss(1);
        hitSomething = true;
      }
    }

    state.projectiles = state.projectiles.filter(function (projectile) {
      if (projectile.owner !== "boss") return true;
      var dx = projectile.x - player.x;
      var dy = projectile.y - player.y;
      if (Math.hypot(dx, dy) > reach + projectile.r + 12) return true;
      if (angleDistance(Math.atan2(dy, dx), angle) > 1.2) return true;
      addParticles(projectile.x, projectile.y, 9, ["#ffc947", "#ff6f61", "#fff8eb"], 170, 0.4);
      hitSomething = true;
      return false;
    });

    if (hitSomething) {
      state.shake = Math.max(state.shake, 4);
      window.Arcade.sound.play("hit");
    }
  }

  function damageBoss(amount) {
    var boss = state.boss;
    if (!boss || boss.dead) return;
    boss.hp = Math.max(0, boss.hp - amount);
    boss.flash = 0.14;
    addParticles(boss.x + (Math.random() - 0.5) * 50, boss.y + (Math.random() - 0.5) * 50, 6, ["#ffc947", "#fff4b8", "#ff8e47"], 130, 0.42);
    if (boss.mode === "dormant") activateBoss();
    if (boss.hp <= 0) {
      defeatBoss();
    } else if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.5) {
      beginBossPhaseTwo();
    }
  }

  function activateBoss() {
    var boss = state.boss;
    if (!boss || boss.dead || boss.mode !== "dormant") return;
    boss.mode = "roar";
    boss.timer = 1.05;
    boss.cooldown = 0.55;
    bossHud.hidden = false;
    showBanner("The Lantern Warden", "Boss awakened");
    state.shake = Math.max(state.shake, 10);
    addParticles(boss.x, boss.y, 26, ["#ffc947", "#5b8def", "#fff8eb"], 180, 0.8);
    window.Arcade.sound.play("boss");
    window.Arcade.vibrate([40, 40, 40]);
  }

  function beginBossPhaseTwo() {
    var boss = state.boss;
    if (!boss || boss.phase === 2 || boss.dead) return;
    boss.phase = 2;
    boss.mode = "phase";
    boss.timer = 1.05;
    boss.lastAction = "";
    state.shake = Math.max(state.shake, 14);
    showBanner("Second phase", "The lantern burns brighter");
    addParticles(boss.x, boss.y, 30, ["#ff6f61", "#ffc947", "#fff8eb"], 230, 0.9);
    var p1 = findEnemySpawn(16);
    var p2 = findEnemySpawn(16);
    state.enemies.push(createEnemy("wisp", p1.x, p1.y));
    state.enemies.push(createEnemy("wisp", p2.x, p2.y));
    window.Arcade.sound.play("boss");
  }

  function defeatBoss() {
    var boss = state.boss;
    if (!boss || boss.dead) return;
    boss.hp = 0;
    boss.dead = true;
    boss.mode = "dead";
    state.bossDefeated = true;
    state.shake = Math.max(state.shake, 18);
    addParticles(boss.x, boss.y, 48, ["#ffc947", "#ff6f61", "#fff8eb", "#5b8def"], 320, 1.1);
    state.enemies.forEach(function (enemy) {
      addParticles(enemy.x, enemy.y, 8, ["#35cdbb", "#fff8eb"], 160, 0.55);
    });
    state.enemies = [];
    state.projectiles = [];
    bossHud.hidden = true;
    state.portalDelay = 1.15;
    showBanner("Warden defeated", "The gate is opening");
    window.Arcade.sound.play("portal");
    window.Arcade.vibrate([50, 40, 70]);
  }

  function chooseBossAction() {
    var boss = state.boss;
    var options = ["fan", "ring"];
    if (state.difficulty !== "easy" || boss.phase === 2) options.push("dash");
    if (boss.phase === 2) options.push("fan");
    var choice = options[Math.floor(Math.random() * options.length)];
    if (choice === boss.lastAction && options.length > 1 && Math.random() < 0.7) {
      choice = options[(options.indexOf(choice) + 1) % options.length];
    }
    boss.lastAction = choice;
    return choice;
  }

  function startBossAttack() {
    var boss = state.boss;
    var player = state.player;
    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var length = Math.hypot(dx, dy) || 1;
    boss.action = chooseBossAction();
    boss.aim.x = dx / length;
    boss.aim.y = dy / length;
    boss.timer = boss.action === "dash" ? 0.72 : boss.action === "fan" ? 0.62 : 0.74;
    boss.mode = "windup";
    window.Arcade.sound.play("attack");
  }

  function spawnBossBullet(x, y, angle, speed) {
    state.projectiles.push({
      owner: "boss",
      x: x,
      y: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 9,
      life: 4.2
    });
  }

  function executeBossAttack() {
    var boss = state.boss;
    var diff = DIFFICULTIES[state.difficulty];
    var player = state.player;
    if (boss.action === "dash") {
      boss.mode = "attack";
      boss.timer = 0.31;
      boss.trailTimer = 0;
      addParticles(boss.x, boss.y, 12, ["#ffc947", "#ff6f61"], 160, 0.45);
      window.Arcade.sound.play("hurt");
      return;
    }
    if (boss.action === "fan") {
      var base = Math.atan2(boss.aim.y, boss.aim.x);
      var count = diff.bullets + (boss.phase === 2 ? 2 : 0);
      var spread = 0.82;
      for (var i = 0; i < count; i += 1) {
        var offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread;
        spawnBossBullet(boss.x + Math.cos(base + offset) * 58, boss.y + Math.sin(base + offset) * 58, base + offset, boss.phase === 2 ? 240 : 215);
      }
    } else {
      var ringCount = 12 + (boss.phase === 2 ? 4 : 0);
      var ringOffset = Math.random() * Math.PI * 2;
      for (var j = 0; j < ringCount; j += 1) {
        var a = ringOffset + (j / ringCount) * Math.PI * 2;
        spawnBossBullet(boss.x + Math.cos(a) * 54, boss.y + Math.sin(a) * 54, a, boss.phase === 2 ? 210 : 185);
      }
    }
    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var length = Math.hypot(dx, dy) || 1;
    if (boss.action === "fan") {
      boss.aim.x = dx / length;
      boss.aim.y = dy / length;
    }
    boss.mode = "recover";
    boss.timer = boss.phase === 2 ? 0.42 : 0.55;
    boss.cooldown = boss.baseCooldown * (boss.phase === 2 ? 0.72 : 1);
    state.shake = Math.max(state.shake, 4);
  }

  function updateBoss(dt) {
    var boss = state.boss;
    if (!boss || boss.dead) return;
    var player = state.player;
    boss.flash = Math.max(0, boss.flash - dt);
    boss.bob += dt * 2.8;
    var dx = player.x - boss.x;
    var dy = player.y - boss.y;
    var dist = Math.hypot(dx, dy) || 1;

    if (boss.mode === "dormant") {
      if (dist < 505) activateBoss();
      return;
    }

    if (boss.mode === "roar") {
      boss.timer -= dt;
      if (boss.timer <= 0) {
        boss.mode = "chase";
        boss.cooldown = 0.45;
      }
    } else if (boss.mode === "chase") {
      boss.cooldown -= dt;
      var chaseSpeed = boss.speed * (boss.phase === 2 ? 1.21 : 1);
      if (dist > 158) {
        boss.x = clamp(boss.x + (dx / dist) * chaseSpeed * dt, WORLD.left + boss.r, WORLD.right - boss.r);
        boss.y = clamp(boss.y + (dy / dist) * chaseSpeed * dt, WORLD.top + boss.r, WORLD.bottom - boss.r);
      } else {
        boss.x = clamp(boss.x - (dy / dist) * chaseSpeed * 0.34 * dt, WORLD.left + boss.r, WORLD.right - boss.r);
        boss.y = clamp(boss.y + (dx / dist) * chaseSpeed * 0.34 * dt, WORLD.top + boss.r, WORLD.bottom - boss.r);
      }
      if (boss.cooldown <= 0 && dist < 620) startBossAttack();
    } else if (boss.mode === "windup") {
      boss.timer -= dt;
      if (boss.action !== "dash") {
        boss.aim.x = dx / dist;
        boss.aim.y = dy / dist;
      }
      if (boss.timer <= 0) executeBossAttack();
    } else if (boss.mode === "attack") {
      boss.timer -= dt;
      var dashSpeed = boss.phase === 2 ? 860 : 760;
      boss.x = clamp(boss.x + boss.aim.x * dashSpeed * dt, WORLD.left + boss.r, WORLD.right - boss.r);
      boss.y = clamp(boss.y + boss.aim.y * dashSpeed * dt, WORLD.top + boss.r, WORLD.bottom - boss.r);
      boss.trailTimer -= dt;
      if (boss.trailTimer <= 0) {
        boss.trailTimer = 0.035;
        addParticles(boss.x, boss.y, 3, ["#ffc947", "#ff6f61", "#fff8eb"], 90, 0.35, { drag: 5 });
      }
      if (boss.timer <= 0) {
        boss.mode = "recover";
        boss.timer = 0.58;
        boss.cooldown = boss.baseCooldown;
      }
    } else if (boss.mode === "recover") {
      boss.timer -= dt;
      if (boss.timer <= 0) {
        boss.mode = "chase";
        boss.cooldown = Math.max(boss.cooldown, boss.baseCooldown * 0.45);
      }
    } else if (boss.mode === "phase") {
      boss.timer -= dt;
      if (boss.timer <= 0) {
        boss.mode = "chase";
        boss.cooldown = 0.55;
      }
    }

    if (boss.mode !== "dormant" && boss.mode !== "phase") {
      var currentDist = distance(player.x, player.y, boss.x, boss.y);
      if (currentDist < boss.r + player.r - 2) {
        hurtPlayer(1, boss.x, boss.y);
        var pushAngle = Math.atan2(player.y - boss.y, player.x - boss.x);
        player.knockX += Math.cos(pushAngle) * 190;
        player.knockY += Math.sin(pushAngle) * 190;
      }
    }
  }

  function updateEnemies(dt) {
    var player = state.player;
    state.enemies.forEach(function (enemy) {
      if (enemy.dead) return;
      enemy.flash = Math.max(0, enemy.flash - dt);
      enemy.spawn = Math.max(0, enemy.spawn - dt);
      enemy.bob += dt * 4;
      enemy.knockX *= Math.pow(0.001, dt);
      enemy.knockY *= Math.pow(0.001, dt);
      if (Math.abs(enemy.knockX) + Math.abs(enemy.knockY) > 4) {
        moveEntity(enemy, enemy.knockX * dt, enemy.knockY * dt);
      }
      var dx = player.x - enemy.x;
      var dy = player.y - enemy.y;
      var length = Math.hypot(dx, dy) || 1;
      if (length > 1) {
        moveEntity(enemy, (dx / length) * enemy.speed * dt, (dy / length) * enemy.speed * dt);
      }
      if (length < enemy.r + player.r) {
        hurtPlayer(1, enemy.x, enemy.y);
        var push = 210 / (length || 1);
        enemy.knockX = -dx * push;
        enemy.knockY = -dy * push;
      }
    });

    for (var i = 0; i < state.enemies.length; i += 1) {
      var a = state.enemies[i];
      if (a.dead) continue;
      for (var j = i + 1; j < state.enemies.length; j += 1) {
        var b = state.enemies[j];
        if (b.dead) continue;
        var sx = b.x - a.x;
        var sy = b.y - a.y;
        var separation = Math.hypot(sx, sy) || 1;
        var minDistance = a.r + b.r + 3;
        if (separation < minDistance) {
          var overlap = (minDistance - separation) * 0.5;
          var nx = sx / separation;
          var ny = sy / separation;
          moveEntity(a, -nx * overlap, -ny * overlap);
          moveEntity(b, nx * overlap, ny * overlap);
        }
      }
    }
    state.enemies = state.enemies.filter(function (enemy) {
      return !enemy.dead;
    });
  }

  function updateProjectiles(dt) {
    var player = state.player;
    state.projectiles = state.projectiles.filter(function (projectile) {
      projectile.life -= dt;
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      if (projectile.life <= 0 || projectile.x < WORLD.left || projectile.x > WORLD.right || projectile.y < WORLD.top || projectile.y > WORLD.bottom) {
        return false;
      }
      if (pointHitsObstacle(projectile.x, projectile.y, projectile.r * 0.6)) {
        addParticles(projectile.x, projectile.y, 5, ["#ffc947", "#ff6f61"], 100, 0.32);
        return false;
      }
      if (distance(projectile.x, projectile.y, player.x, player.y) < projectile.r + player.r) {
        addParticles(projectile.x, projectile.y, 9, ["#ffc947", "#ff6f61", "#fff8eb"], 150, 0.4);
        hurtPlayer(1, projectile.x, projectile.y);
        return false;
      }
      return true;
    });
  }

  function updateParticles(dt) {
    state.particles.forEach(function (particle) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += particle.gravity * dt;
      particle.vx -= particle.vx * particle.drag * dt;
      particle.vy -= particle.vy * particle.drag * dt;
    });
    state.particles = state.particles.filter(function (particle) {
      return particle.life > 0;
    });
  }

  function updateSlashes(dt) {
    state.slashes.forEach(function (slash) {
      slash.life -= dt;
    });
    state.slashes = state.slashes.filter(function (slash) {
      return slash.life > 0;
    });
  }

  function spawnPortal() {
    state.portal = { x: PORTAL_POS.x, y: PORTAL_POS.y, age: 0 };
    state.portalDelay = -1;
    showBanner(state.floor === 3 ? "The way out" : "Room clear", "Enter the gate");
    addParticles(PORTAL_POS.x, PORTAL_POS.y, 26, ["#ffc947", "#35cdbb", "#fff8eb"], 190, 0.8);
    window.Arcade.sound.play("portal");
    window.Arcade.vibrate(25);
  }

  function nextFloor() {
    if (state.floor >= 3) {
      state.floorsCleared = 3;
      winRun();
      return;
    }
    state.floorsCleared = Math.max(state.floorsCleared, state.floor);
    state.portal = null;
    setupFloor(state.floor + 1, true);
    healPlayer(1);
    snapCamera();
    showBanner(
      "Floor " + state.floor,
      state.floor === 3 ? "Find the Warden" : "Clear the room"
    );
  }

  function updatePortal(dt) {
    if (!state.portal) return;
    state.portal.age += dt;
    var player = state.player;
    if (distance(state.portal.x, state.portal.y, player.x, player.y) < player.r + 38) {
      state.portal = null;
      if (state.floor === 3) {
        state.floorsCleared = 3;
        winRun();
      } else {
        window.Arcade.sound.play("portal");
        nextFloor();
      }
    }
  }

  function updateBossHud() {
    var boss = state.boss;
    if (!boss || boss.dead || boss.mode === "dormant") {
      bossHud.hidden = true;
      return;
    }
    bossHud.hidden = false;
    var percent = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
    bossBarFill.style.width = percent + "%";
    bossHpText.textContent = percent + "%";
    bossBar.setAttribute("aria-valuenow", String(percent));
  }

  function updateGame(dt) {
    updateTimer(dt);
    var player = state.player;

    var ix = 0;
    var iy = 0;
    var analog = 1;
    if (input.joystick.active) {
      ix = input.joystick.x;
      iy = input.joystick.y;
      analog = Math.min(1, Math.hypot(ix, iy));
    } else {
      ix = (input.keys.right ? 1 : 0) - (input.keys.left ? 1 : 0);
      iy = (input.keys.down ? 1 : 0) - (input.keys.up ? 1 : 0);
    }
    var moveLength = Math.hypot(ix, iy);
    player.moving = moveLength > 0.12;
    if (player.moving) {
      ix /= moveLength;
      iy /= moveLength;
      analog = input.joystick.active ? Math.max(0.38, analog) : 1;
      player.faceX = ix;
      player.faceY = iy;
      moveEntity(player, ix * player.speed * analog * dt, iy * player.speed * analog * dt);
      player.stepTimer -= dt;
      if (player.stepTimer <= 0) {
        player.stepTimer = 0.20;
        addParticles(player.x, player.y + 15, 1, [FLOOR_ACCENTS[state.floor - 1]], 32, 0.34, { drag: 5 });
      }
    }

    if (Math.abs(player.knockX) + Math.abs(player.knockY) > 4) {
      moveEntity(player, player.knockX * dt, player.knockY * dt);
    }
    player.knockX *= Math.pow(0.002, dt);
    player.knockY *= Math.pow(0.002, dt);
    player.invuln = Math.max(0, player.invuln - dt);
    player.attackCooldown = Math.max(0, player.attackCooldown - dt);
    player.attackAnim = Math.max(0, player.attackAnim - dt);

    if (input.attackHeld) attemptAttack();

    updateEnemies(dt);
    updateBoss(dt);
    updateProjectiles(dt);
    updateParticles(dt);
    updateSlashes(dt);

    if (!state.portal && state.portalDelay < 0) {
      if (state.floor < 3 && state.enemies.length === 0) {
        state.portalDelay = 0.55;
      }
    }
    if (state.portalDelay > 0) {
      state.portalDelay -= dt;
      if (state.portalDelay <= 0) spawnPortal();
    }

    updatePortal(dt);
    updateBossHud();
    updateCamera(dt);
    state.shake = Math.max(0, state.shake - state.shake * 7 * dt - 2 * dt);
    state.hurtFlash = Math.max(0, state.hurtFlash - dt);
  }

  function pauseGame() {
    if (state.screen !== "running" || state.paused) return;
    state.paused = true;
    state.shake = 0;
    pauseScreen.hidden = false;
    input.attackHeld = false;
    input.joystick.active = false;
    input.joystick.x = 0;
    input.joystick.y = 0;
    input.keys.up = input.keys.down = input.keys.left = input.keys.right = false;
    joystickKnob.style.transform = "translate(-50%, -50%)";
  }

  function resumeGame() {
    if (state.screen !== "running" || !state.paused) return;
    state.paused = false;
    pauseScreen.hidden = true;
  }

  function leavePauseForStart() {
    state.paused = false;
    pauseScreen.hidden = true;
    endScreen.hidden = true;
    selectedDifficulty = state.difficulty;
    showStartScreen();
  }

  function drawTorches(now) {
    var ctx = view.ctx;
    state.torches.forEach(function (torch, index) {
      var flicker = 0.82 + Math.sin(now * 6.2 + index * 1.7) * 0.1 + Math.sin(now * 11 + index) * 0.04;
      var glowRadius = 86 * flicker;
      var glow = ctx.createRadialGradient(torch.x, torch.y, 3, torch.x, torch.y, glowRadius);
      glow.addColorStop(0, "rgba(255,211,106,0.36)");
      glow.addColorStop(0.47, "rgba(255,180,61,0.12)");
      glow.addColorStop(1, "rgba(255,180,61,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(torch.x, torch.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(torch.x, torch.y);
      var toRight = torch.x < WORLD.w / 2;
      ctx.scale(toRight ? 1 : -1, 1);
      ctx.fillStyle = "#162747";
      roundRectPath(ctx, -6, 10, 12, 28, 5);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,248,235,0.28)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#ffb53d";
      roundRectPath(ctx, -3, 4, 6, 22, 3);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -19 - flicker * 5);
      ctx.bezierCurveTo(14, -5, 11, 9, 0, 12);
      ctx.bezierCurveTo(-11, 8, -9, -3, -5, -10);
      ctx.bezierCurveTo(-2, -4, 2, -6, 0, -19 - flicker * 5);
      ctx.fillStyle = "#ff6f61";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.bezierCurveTo(5, -1, 4, 6, 0, 8);
      ctx.bezierCurveTo(-4, 5, -4, 0, 0, -8);
      ctx.fillStyle = "#fff4b8";
      ctx.fill();
      ctx.restore();
    });
  }

  function drawAmbientMotes(now) {
    var ctx = view.ctx;
    var accent = FLOOR_ACCENTS[state.floor - 1];
    ctx.save();
    ctx.fillStyle = accent;
    for (var i = 0; i < 26; i += 1) {
      var x = 90 + ((i * 149 + state.floor * 71) % (WORLD.w - 180));
      var baseY = 90 + ((i * 97 + state.floor * 53) % (WORLD.h - 180));
      var y = baseY + Math.sin(now * 0.8 + i * 1.7) * 14;
      var alpha = 0.1 + (Math.sin(now * 1.5 + i) + 1) * 0.055;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(x, y, i % 4 === 0 ? 2.2 : 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPortal(now) {
    if (!state.portal) return;
    var ctx = view.ctx;
    var portal = state.portal;
    var pulse = 1 + Math.sin(now * 3.4) * 0.05;
    ctx.save();
    ctx.translate(portal.x, portal.y);
    var glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 105);
    glow.addColorStop(0, "rgba(255,248,235,0.8)");
    glow.addColorStop(0.22, "rgba(53,205,187,0.42)");
    glow.addColorStop(0.6, "rgba(255,201,71,0.14)");
    glow.addColorStop(1, "rgba(255,201,71,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 105, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(now * 0.8);
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = "rgba(255,248,235,0.74)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 39 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-now * 1.35);
    ctx.strokeStyle = "rgba(53,205,187,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0.2, Math.PI * 1.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 27, Math.PI * 1.45, Math.PI * 2.2);
    ctx.stroke();
    ctx.restore();

    var core = ctx.createRadialGradient(-4, -5, 1, 0, 0, 26);
    core.addColorStop(0, "#fffdf8");
    core.addColorStop(0.35, "#ffc947");
    core.addColorStop(1, "#35cdbb");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2);
    ctx.fill();

    for (var i = 0; i < 3; i += 1) {
      var angle = now * 1.6 + (i / 3) * Math.PI * 2;
      var radius = 51 + Math.sin(now * 2 + i) * 5;
      ctx.fillStyle = i === 1 ? "#ffc947" : "#fff8eb";
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * radius, Math.sin(angle) * radius, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBossTelegraph(now) {
    var boss = state.boss;
    if (!boss || boss.dead || boss.mode !== "windup") return;
    var ctx = view.ctx;
    var progress = 1 - boss.timer / (boss.action === "dash" ? 0.72 : boss.action === "fan" ? 0.62 : 0.74);
    var pulse = 0.55 + Math.sin(now * 18) * 0.22;
    ctx.save();
    if (boss.action === "dash") {
      ctx.strokeStyle = "rgba(255,111,97," + (pulse + progress * 0.2) + ")";
      ctx.lineWidth = 5;
      ctx.setLineDash([18, 14]);
      ctx.lineDashOffset = -now * 90;
      ctx.beginPath();
      ctx.moveTo(boss.x, boss.y);
      ctx.lineTo(boss.x + boss.aim.x * 1150, boss.y + boss.aim.y * 1150);
      ctx.stroke();
      ctx.setLineDash([]);
      var endX = boss.x + boss.aim.x * 210;
      var endY = boss.y + boss.aim.y * 210;
      ctx.save();
      ctx.translate(endX, endY);
      ctx.rotate(Math.atan2(boss.aim.y, boss.aim.x));
      ctx.fillStyle = "rgba(255,111,97,0.55)";
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-7, -9);
      ctx.lineTo(-7, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (boss.action === "fan") {
      var aim = Math.atan2(boss.aim.y, boss.aim.x);
      ctx.fillStyle = "rgba(255,201,71,0.08)";
      ctx.strokeStyle = "rgba(255,201,71," + (0.22 + progress * 0.26) + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(boss.x, boss.y);
      ctx.arc(boss.x, boss.y, 660, aim - 0.42, aim + 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(255,111,97," + (0.3 + progress * 0.34) + ")";
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 12]);
      ctx.lineDashOffset = now * 40;
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, 95 + progress * 35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawBoss(now) {
    var boss = state.boss;
    if (!boss || boss.dead) return;
    var ctx = view.ctx;
    var bob = Math.sin(boss.bob) * 4;
    var dormant = boss.mode === "dormant";
    var enraged = boss.phase === 2;
    var aimAngle = Math.atan2(boss.aim.y, boss.aim.x);

    ctx.save();
    ctx.translate(boss.x, boss.y + bob);

    ctx.fillStyle = "rgba(3,8,20,0.5)";
    ctx.beginPath();
    ctx.ellipse(0, boss.r + 20, 62, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    var aura = ctx.createRadialGradient(0, 0, boss.r * 0.4, 0, 0, boss.r * 2.25);
    aura.addColorStop(0, enraged ? "rgba(255,111,97,0.2)" : "rgba(255,201,71,0.14)");
    aura.addColorStop(1, "rgba(255,201,71,0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, boss.r * 2.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = enraged ? "#9a4d56" : "#3654a7";
    ctx.lineWidth = 15;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-38, 12);
    ctx.quadraticCurveTo(-82, 4, -82, 42);
    ctx.quadraticCurveTo(-79, 57, -62, 52);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(38, 12);
    ctx.quadraticCurveTo(82, 4, 82, 42);
    ctx.quadraticCurveTo(79, 57, 62, 52);
    ctx.stroke();

    ctx.strokeStyle = "#ffc947";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-36, -39);
    ctx.quadraticCurveTo(-51, -65, -33, -78);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(36, -39);
    ctx.quadraticCurveTo(51, -65, 33, -78);
    ctx.stroke();

    var body = ctx.createLinearGradient(-25, -60, 45, 55);
    body.addColorStop(0, enraged ? "#ff9a82" : "#74a5ff");
    body.addColorStop(0.45, enraged ? "#cc5b5d" : "#4c73cc");
    body.addColorStop(1, "#294184");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, boss.r, boss.r + 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0a142a";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.strokeStyle = enraged ? "#ffdf9a" : "#ffc947";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-37, -33);
    ctx.quadraticCurveTo(0, -48, 37, -33);
    ctx.stroke();

    ctx.fillStyle = "rgba(10,20,42,0.38)";
    ctx.beginPath();
    ctx.ellipse(0, 30, 34, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    var corePulse = 1 + Math.sin(now * (enraged ? 8 : 4.2)) * 0.1;
    var coreRadius = (enraged ? 28 : 23) * corePulse;
    var coreGlow = ctx.createRadialGradient(-5, -5, 2, 0, 0, coreRadius * 2.3);
    coreGlow.addColorStop(0, "rgba(255,248,235,0.86)");
    coreGlow.addColorStop(0.22, "rgba(255,201,71,0.66)");
    coreGlow.addColorStop(0.56, "rgba(255,142,71,0.22)");
    coreGlow.addColorStop(1, "rgba(255,142,71,0)");
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(0, 7, coreRadius * 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#14264a";
    ctx.beginPath();
    ctx.arc(0, 8, coreRadius + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffc947";
    ctx.lineWidth = 3;
    ctx.stroke();

    var core = ctx.createRadialGradient(-4, 2, 1, 0, 8, coreRadius);
    core.addColorStop(0, "#fffdf8");
    core.addColorStop(0.35, "#ffdd6b");
    core.addColorStop(1, enraged ? "#ff6f61" : "#ff9b45");
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 8, coreRadius, 0, Math.PI * 2);
    ctx.fill();

    var eyeShiftX = Math.cos(aimAngle) * 3.5;
    var eyeShiftY = Math.sin(aimAngle) * 2.4;
    if (dormant) {
      ctx.strokeStyle = "rgba(255,248,235,0.65)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-27, -20);
      ctx.lineTo(-11, -20);
      ctx.moveTo(11, -20);
      ctx.lineTo(27, -20);
      ctx.stroke();
    } else {
      [-18, 18].forEach(function (eyeX) {
        ctx.fillStyle = "#fff8eb";
        ctx.beginPath();
        ctx.arc(eyeX, -20, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1b2640";
        ctx.beginPath();
        ctx.arc(eyeX + eyeShiftX, -20 + eyeShiftY, 2.8, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    if (enraged) {
      ctx.strokeStyle = "rgba(255,223,154,0.6)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-26, 36);
      ctx.lineTo(-18, 46);
      ctx.lineTo(-25, 53);
      ctx.moveTo(26, 34);
      ctx.lineTo(19, 45);
      ctx.lineTo(27, 52);
      ctx.stroke();
    }

    if (boss.flash > 0) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(0.8, boss.flash * 5);
      ctx.fillStyle = "#fff8eb";
      ctx.beginPath();
      ctx.ellipse(0, 0, boss.r, boss.r + 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawEnemy(enemy, now) {
    var ctx = view.ctx;
    var alpha = 1 - Math.max(0, enemy.spawn) / 0.5;
    if (alpha <= 0) return;
    var bob = Math.sin(enemy.bob + now * 2.4) * 3;
    var isBrute = enemy.type === "brute";
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(enemy.x, enemy.y + bob);

    ctx.fillStyle = "rgba(3,8,20,0.4)";
    ctx.beginPath();
    ctx.ellipse(0, enemy.r + 5, enemy.r * 0.95, enemy.r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isBrute) {
      ctx.fillStyle = "#ff8a68";
      ctx.strokeStyle = "#0a142a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-enemy.r, 0);
      ctx.quadraticCurveTo(-enemy.r, -enemy.r, 0, -enemy.r);
      ctx.quadraticCurveTo(enemy.r, -enemy.r, enemy.r, 0);
      ctx.quadraticCurveTo(enemy.r, enemy.r, 0, enemy.r);
      ctx.quadraticCurveTo(-enemy.r, enemy.r, -enemy.r, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffc947";
      ctx.beginPath();
      ctx.moveTo(-14, -enemy.r + 2);
      ctx.lineTo(-21, -enemy.r - 13);
      ctx.lineTo(-5, -enemy.r + 1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(14, -enemy.r + 2);
      ctx.lineTo(21, -enemy.r - 13);
      ctx.lineTo(5, -enemy.r + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fff8eb";
      ctx.beginPath();
      ctx.arc(-8, -4, 5, 0, Math.PI * 2);
      ctx.arc(8, -4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1b2640";
      ctx.beginPath();
      ctx.arc(-8, -3, 2, 0, Math.PI * 2);
      ctx.arc(8, -3, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#7a2b2b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, 10);
      ctx.quadraticCurveTo(0, 15, 6, 10);
      ctx.stroke();
    } else {
      var bodyGradient = ctx.createLinearGradient(0, -enemy.r, 0, enemy.r);
      bodyGradient.addColorStop(0, "#7af3e5");
      bodyGradient.addColorStop(1, "#29a99b");
      ctx.fillStyle = bodyGradient;
      ctx.strokeStyle = "#0a142a";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-enemy.r, 5);
      ctx.bezierCurveTo(-enemy.r, -enemy.r * 0.9, -enemy.r * 0.6, -enemy.r * 1.1, 0, -enemy.r);
      ctx.bezierCurveTo(enemy.r * 0.6, -enemy.r * 1.1, enemy.r, -enemy.r * 0.9, enemy.r, 5);
      ctx.quadraticCurveTo(enemy.r, enemy.r, enemy.r * 0.55, enemy.r);
      ctx.quadraticCurveTo(0, enemy.r + 3, -enemy.r * 0.55, enemy.r);
      ctx.quadraticCurveTo(-enemy.r, enemy.r, -enemy.r, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,248,235,0.56)";
      ctx.beginPath();
      ctx.ellipse(-5, -6, 4.5, 3.4, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff8eb";
      ctx.beginPath();
      ctx.arc(-6, 0, 4.2, 0, Math.PI * 2);
      ctx.arc(6, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1b2640";
      ctx.beginPath();
      ctx.arc(-5, 0.5, 1.9, 0, Math.PI * 2);
      ctx.arc(7, 0.5, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(27,38,64,0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4, 8);
      ctx.quadraticCurveTo(0, 11, 4, 8);
      ctx.stroke();
    }

    if (enemy.flash > 0) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = enemy.flash * 4.5;
      ctx.fillStyle = "#fff8eb";
      ctx.beginPath();
      ctx.arc(0, 0, enemy.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();

    if (enemy.hp < enemy.maxHp) {
      var barWidth = isBrute ? 38 : 28;
      ctx.fillStyle = "rgba(4,10,24,0.6)";
      roundRectPath(ctx, enemy.x - barWidth / 2, enemy.y - enemy.r - 13, barWidth, 5, 3);
      ctx.fill();
      ctx.fillStyle = "#ffc947";
      roundRectPath(ctx, enemy.x - barWidth / 2, enemy.y - enemy.r - 13, barWidth * (enemy.hp / enemy.maxHp), 5, 3);
      ctx.fill();
    }
  }

  function drawPlayer(now) {
    var player = state.player;
    if (!player) return;
    var ctx = view.ctx;
    var blink = player.invuln > 0 && Math.floor(now * 16) % 2 === 0;
    var movingBob = player.moving ? Math.sin(now * 14) * 2 : Math.sin(now * 3) * 1.2;
    var angle = Math.atan2(player.faceY, player.faceX) + Math.PI / 2;

    ctx.save();
    if (blink) ctx.globalAlpha = 0.36;
    ctx.translate(player.x, player.y + movingBob);
    ctx.fillStyle = "rgba(3,8,20,0.46)";
    ctx.beginPath();
    ctx.ellipse(0, 17 - movingBob, 20, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (player.invuln > 0) {
      ctx.strokeStyle = "rgba(255,248,235,0.38)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 25 + Math.sin(now * 18) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(angle);
    ctx.fillStyle = "#ff6f61";
    ctx.strokeStyle = "#0a142a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-13, 4);
    ctx.quadraticCurveTo(-19, 19, -8, 22);
    ctx.quadraticCurveTo(0, 14, 8, 22);
    ctx.quadraticCurveTo(19, 19, 13, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    var body = ctx.createLinearGradient(-12, -14, 12, 16);
    body.addColorStop(0, "#fff3c4");
    body.addColorStop(1, "#ffc947");
    ctx.fillStyle = body;
    ctx.strokeStyle = "#0a142a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fff8eb";
    ctx.beginPath();
    ctx.arc(0, -3, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#22335d";
    roundRectPath(ctx, -9, -11, 18, 7.5, 3.5);
    ctx.fill();
    ctx.fillStyle = "#35cdbb";
    ctx.beginPath();
    ctx.arc(-4.5, -7.2, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff8eb";
    ctx.beginPath();
    ctx.arc(1, -7.2, 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#ff6f61";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.quadraticCurveTo(7, -24, 2, -29);
    ctx.stroke();

    var swordSwing = player.attackAnim > 0 ? Math.sin((1 - player.attackAnim / 0.2) * Math.PI) * 0.45 : 0;
    ctx.save();
    ctx.translate(15, 2);
    ctx.rotate(-0.34 + swordSwing);
    ctx.strokeStyle = "#e8f0ff";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, -29);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-1, 6);
    ctx.lineTo(-1, -28);
    ctx.stroke();
    ctx.strokeStyle = "#ffc947";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-7, 4);
    ctx.lineTo(7, 4);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function drawProjectiles() {
    var ctx = view.ctx;
    state.projectiles.forEach(function (projectile) {
      ctx.save();
      var speed = Math.hypot(projectile.vx, projectile.vy) || 1;
      ctx.strokeStyle = "rgba(255,201,71,0.28)";
      ctx.lineWidth = projectile.r * 0.75;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(projectile.x, projectile.y);
      ctx.lineTo(projectile.x - (projectile.vx / speed) * 28, projectile.y - (projectile.vy / speed) * 28);
      ctx.stroke();
      var glow = ctx.createRadialGradient(projectile.x - 2, projectile.y - 2, 1, projectile.x, projectile.y, projectile.r * 2.5);
      glow.addColorStop(0, "rgba(255,248,235,0.95)");
      glow.addColorStop(0.35, "rgba(255,201,71,0.52)");
      glow.addColorStop(1, "rgba(255,111,97,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(projectile.x, projectile.y, projectile.r * 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff9b45";
      ctx.strokeStyle = "#70251d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(projectile.x, projectile.y, projectile.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff4b8";
      ctx.beginPath();
      ctx.arc(projectile.x - 2.5, projectile.y - 2.5, projectile.r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function drawParticles() {
    var ctx = view.ctx;
    state.particles.forEach(function (particle) {
      var alpha = Math.min(1, particle.life / particle.max);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      if (particle.shape === "square") {
        ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
      } else {
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size * alpha + 1, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  function drawSlashes(now) {
    var ctx = view.ctx;
    state.slashes.forEach(function (slash) {
      var progress = 1 - slash.life / slash.max;
      var alpha = Math.max(0, 1 - progress);
      var start = slash.angle - 1.06;
      var end = start + 2.12 * Math.min(1, progress * 2.6 + 0.22);
      ctx.save();
      ctx.translate(slash.x, slash.y);
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(255,248,235," + (alpha * 0.85) + ")";
      ctx.lineWidth = 9 * (1 - progress) + 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, 61, start, end);
      ctx.stroke();
      ctx.strokeStyle = "rgba(53,205,187," + (alpha * 0.5) + ")";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 67 + progress * 4, start + 0.08, end);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawScreenEffects(now) {
    var ctx = view.ctx;
    var vignette = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.32, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.72);
    vignette.addColorStop(0, "rgba(5,12,28,0)");
    vignette.addColorStop(1, "rgba(3,8,20,0.45)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, view.w, view.h);

    if (state.hurtFlash > 0) {
      var edge = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.28, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.7);
      edge.addColorStop(0, "rgba(255,80,70,0)");
      edge.addColorStop(1, "rgba(255,80,70," + (state.hurtFlash * 0.48) + ")");
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  function render(now) {
    var ctx = view.ctx;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    ctx.fillStyle = "#071022";
    ctx.fillRect(0, 0, view.w, view.h);

    var shakeX = 0;
    var shakeY = 0;
    if (state.shake > 0.2) {
      shakeX = (Math.random() * 2 - 1) * state.shake;
      shakeY = (Math.random() * 2 - 1) * state.shake;
    }

    ctx.save();
    ctx.translate(view.w / 2 + shakeX, view.h / 2 + shakeY);
    ctx.scale(view.scale, view.scale);
    ctx.translate(-state.camera.x, -state.camera.y);

    if (state.background) ctx.drawImage(state.background, 0, 0);
    drawTorches(now);
    drawAmbientMotes(now);
    drawPortal(now);
    drawBossTelegraph(now);

    var drawables = [];
    state.enemies.forEach(function (enemy) {
      if (!enemy.dead) drawables.push({ y: enemy.y, draw: function () { drawEnemy(enemy, now); } });
    });
    if (state.boss && !state.boss.dead) {
      drawables.push({ y: state.boss.y, draw: function () { drawBoss(now); } });
    }
    if (state.player) {
      drawables.push({ y: state.player.y, draw: function () { drawPlayer(now); } });
    }
    drawables.sort(function (a, b) { return a.y - b.y; });
    drawables.forEach(function (drawable) { drawable.draw(); });

    drawProjectiles();
    drawSlashes(now);
    drawParticles();
    ctx.restore();
    drawScreenEffects(now);
  }

  function isPlayable() {
    return state.screen === "running" && !state.paused;
  }

  function resetJoystick() {
    joystickPointer = null;
    input.joystick.active = false;
    input.joystick.x = 0;
    input.joystick.y = 0;
    joystickKnob.style.transform = "translate(-50%, -50%)";
  }

  function updateJoystick(event) {
    var rect = joystick.getBoundingClientRect();
    var centerX = rect.left + rect.width / 2;
    var centerY = rect.top + rect.height / 2;
    joystickRadius = rect.width * 0.3;
    var dx = event.clientX - centerX;
    var dy = event.clientY - centerY;
    var length = Math.hypot(dx, dy);
    if (length > joystickRadius) {
      dx = (dx / length) * joystickRadius;
      dy = (dy / length) * joystickRadius;
    }
    input.joystick.x = dx / joystickRadius;
    input.joystick.y = dy / joystickRadius;
    joystickKnob.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px))";
  }

  function bindInput() {
    document.addEventListener("keydown", function (event) {
      if (event.code === "KeyP" || event.code === "Escape") {
        if (state.screen === "running") {
          event.preventDefault();
          if (state.paused) resumeGame();
          else pauseGame();
        }
        return;
      }
      if (!isPlayable()) return;
      var direction = MOVE_KEYS[event.code];
      if (direction) {
        input.keys[direction] = true;
        event.preventDefault();
      }
      if (event.code === "Space" || event.code === "KeyJ" || event.code === "KeyK") {
        input.attackHeld = true;
        event.preventDefault();
      }
    });

    document.addEventListener("keyup", function (event) {
      var direction = MOVE_KEYS[event.code];
      if (direction) input.keys[direction] = false;
      if (event.code === "Space" || event.code === "KeyJ" || event.code === "KeyK") {
        input.attackHeld = false;
      }
    });

    window.addEventListener("blur", function () {
      input.keys.up = input.keys.down = input.keys.left = input.keys.right = false;
      input.attackHeld = false;
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden && state.screen === "running" && !state.paused) pauseGame();
    });

    joystick.addEventListener("pointerdown", function (event) {
      if (!isPlayable()) return;
      event.preventDefault();
      joystickPointer = event.pointerId;
      input.joystick.active = true;
      joystick.setPointerCapture(event.pointerId);
      updateJoystick(event);
    });
    joystick.addEventListener("pointermove", function (event) {
      if (joystickPointer !== event.pointerId) return;
      event.preventDefault();
      updateJoystick(event);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (type) {
      joystick.addEventListener(type, function (event) {
        if (joystickPointer !== null && event.pointerId !== joystickPointer) return;
        resetJoystick();
      });
    });

    var releaseAttack = function () {
      input.attackHeld = false;
      attackButton.classList.remove("is-pressed");
    };
    attackButton.addEventListener("pointerdown", function (event) {
      if (!isPlayable()) return;
      event.preventDefault();
      attackButton.setPointerCapture(event.pointerId);
      input.attackHeld = true;
      attackButton.classList.add("is-pressed");
      attemptAttack();
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (type) {
      attackButton.addEventListener(type, releaseAttack);
    });
    attackButton.addEventListener("contextmenu", function (event) { event.preventDefault(); });
  }

  difficultyButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      selectDifficulty(button.getAttribute("data-difficulty"));
      window.Arcade.sound.play("ui");
    });
  });

  startRunButton.addEventListener("click", startRun);
  document.getElementById("retryButton").addEventListener("click", function () {
    startRun();
  });
  document.getElementById("changeDifficultyButton").addEventListener("click", function () {
    selectedDifficulty = state.difficulty;
    showStartScreen();
  });
  document.getElementById("dungeonPauseButton").addEventListener("click", pauseGame);
  document.getElementById("resumeButton").addEventListener("click", resumeGame);
  document.getElementById("restartButton").addEventListener("click", function () {
    startRun();
  });
  topbarBack.addEventListener("click", function (event) {
    if (state.screen === "running") {
      event.preventDefault();
      pauseGame();
    }
  });

  var lastFrame = performance.now();
  function loop(timestamp) {
    var delta = (timestamp - lastFrame) / 1000;
    lastFrame = timestamp;
    var dt = clamp(delta, 0, 0.04);
    if (state.screen === "running" && !state.paused) {
      updateGame(dt);
    }
    render(timestamp / 1000);
    window.requestAnimationFrame(loop);
  }

  selectedDifficulty = window.Arcade.records.get().dungeon.last;
  if (!DIFFICULTIES[selectedDifficulty]) selectedDifficulty = "normal";
  showStartScreen();
  bindInput();
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  if (window.ResizeObserver) {
    new ResizeObserver(resizeCanvas).observe(stage);
  }
  window.addEventListener("orientationchange", function () {
    window.setTimeout(resizeCanvas, 180);
  });
  window.requestAnimationFrame(loop);
})();