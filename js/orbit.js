(function () {
  "use strict";

  var canvas = document.getElementById("orbitCanvas");
  var stage = document.getElementById("orbitStage");
  var hud = document.getElementById("orbitHud");
  var heartsEl = document.getElementById("orbitHearts");
  var scoreEl = document.getElementById("orbitScore");
  var comboEl = document.getElementById("orbitCombo");
  var comboWrap = document.getElementById("orbitComboChip");
  var dragHint = document.getElementById("orbitDragHint");
  var startScreen = document.getElementById("orbitStartScreen");
  var endScreen = document.getElementById("orbitEndScreen");
  var pauseScreen = document.getElementById("orbitPauseScreen");
  var startBest = document.getElementById("orbitStartBest");
  var topbarBest = document.getElementById("topbarBest");
  var finalScore = document.getElementById("orbitFinalScore");
  var endBest = document.getElementById("orbitEndBest");
  var endCatches = document.getElementById("orbitEndCatches");
  var endTime = document.getElementById("orbitEndTime");
  var endKicker = document.getElementById("orbitEndKicker");
  var endTitle = document.getElementById("orbitEndTitle");
  var newRecord = document.getElementById("orbitNewRecord");
  var topbarBack = document.getElementById("topbarBack");
  var startButton = document.getElementById("orbitStartButton");

  var view = { w: 1, h: 1, dpr: 1, ctx: canvas.getContext("2d") };
  var state = {
    phase: "start",
    paused: false,
    score: 0,
    lives: 3,
    maxLives: 3,
    combo: 0,
    multiplier: 1,
    catches: 0,
    time: 0,
    invuln: 0,
    spawnTimer: 0.8,
    spawnCount: 0,
    starsSinceGold: 0,
    lastWasMeteor: false,
    objects: [],
    particles: [],
    floaters: [],
    shake: 0,
    flash: 0,
    player: { x: 0, y: 0, targetX: 0, width: 88 }
  };
  var input = { left: false, right: false };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function resizeCanvas() {
    var fitted = window.Arcade.fitCanvas(canvas);
    view.w = fitted.width;
    view.h = fitted.height;
    view.dpr = fitted.dpr;
    view.ctx = fitted.ctx;
    state.player.y = view.h - Math.max(76, view.h * 0.115);
    state.player.x = clamp(state.player.x || view.w / 2, 50, view.w - 50);
    state.player.targetX = clamp(state.player.targetX || view.w / 2, 50, view.w - 50);
  }

  function setHud() {
    scoreEl.textContent = window.Arcade.formatScore(state.score);
    comboEl.textContent = "x" + state.multiplier;
    comboWrap.style.opacity = state.multiplier > 1 ? "1" : "0.68";
    var hearts = "";
    for (var i = 0; i < state.maxLives; i += 1) {
      hearts += '<span class="heart' + (i < state.lives ? "" : " is-empty") + '" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#icon-heart"></use></svg></span>';
    }
    heartsEl.innerHTML = hearts;
    heartsEl.parentElement.setAttribute("aria-label", "Lives " + Math.max(0, state.lives) + " of " + state.maxLives);
  }

  function refreshBest() {
    var best = window.Arcade.records.get().orbit.best;
    topbarBest.textContent = window.Arcade.formatScore(best);
    startBest.textContent = window.Arcade.formatScore(best);
  }

  function addBurst(x, y, colors, count, speed, shape) {
    for (var i = 0; i < count; i += 1) {
      if (state.particles.length > 180) break;
      var angle = Math.random() * Math.PI * 2;
      var velocity = speed * (0.35 + Math.random() * 0.75);
      var life = 0.45 + Math.random() * 0.55;
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        size: 2 + Math.random() * 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: life,
        max: life,
        spin: (Math.random() - 0.5) * 9,
        angle: Math.random() * Math.PI,
        shape: shape || "circle"
      });
    }
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x: x, y: y, text: text, color: color, life: 0.8, max: 0.8 });
  }

  function startRun() {
    state.phase = "running";
    state.paused = false;
    state.score = 0;
    state.lives = state.maxLives;
    state.combo = 0;
    state.multiplier = 1;
    state.catches = 0;
    state.time = 0;
    state.invuln = 0;
    state.spawnTimer = 0.65;
    state.spawnCount = 0;
    state.starsSinceGold = 0;
    state.lastWasMeteor = false;
    state.objects = [];
    state.particles = [];
    state.floaters = [];
    state.shake = 0;
    state.flash = 0;
    state.player.x = view.w / 2;
    state.player.targetX = view.w / 2;
    input.left = false;
    input.right = false;
    startScreen.hidden = true;
    endScreen.hidden = true;
    pauseScreen.hidden = true;
    hud.hidden = false;
    dragHint.hidden = false;
    newRecord.hidden = true;
    setHud();
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    window.Arcade.sound.play("start");
  }

  function showStart() {
    state.phase = "start";
    state.paused = false;
    state.objects = [];
    state.particles = [];
    state.floaters = [];
    startScreen.hidden = false;
    endScreen.hidden = true;
    pauseScreen.hidden = true;
    hud.hidden = true;
    dragHint.hidden = true;
    refreshBest();
  }

  function endRun() {
    if (state.phase !== "running") return;
    state.phase = "ended";
    state.paused = false;
    var result = window.Arcade.records.setOrbitBest(state.score);
    hud.hidden = true;
    dragHint.hidden = true;
    pauseScreen.hidden = true;
    endScreen.hidden = false;
    finalScore.textContent = window.Arcade.formatScore(state.score);
    endBest.textContent = window.Arcade.formatScore(result.records.orbit.best);
    endCatches.textContent = window.Arcade.formatScore(state.catches);
    endTime.textContent = window.Arcade.formatTime(state.time * 1000);
    newRecord.hidden = !result.isNew;
    if (result.isNew) {
      endKicker.textContent = "New personal best";
      endTitle.textContent = "The sky likes you.";
      window.Arcade.sound.play("victory");
      window.Arcade.confetti(endScreen, ["#ffc947", "#ff6f61", "#35cdbb", "#5b8def", "#fff8eb"]);
      window.Arcade.vibrate([30, 40, 30, 40, 70]);
    } else {
      endKicker.textContent = "Sky run over";
      endTitle.textContent = state.score >= 20 ? "Good catching." : "Warm-up complete.";
      window.Arcade.sound.play("lose");
      window.Arcade.vibrate([55, 50, 90]);
    }
    refreshBest();
  }

  function pauseGame() {
    if (state.phase !== "running" || state.paused) return;
    state.paused = true;
    pauseScreen.hidden = false;
    input.left = false;
    input.right = false;
  }

  function resumeGame() {
    if (state.phase !== "running" || !state.paused) return;
    state.paused = false;
    pauseScreen.hidden = true;
  }

  function spawnObject() {
    state.spawnCount += 1;
    var type = "star";
    var meteorChance = 0.14 + Math.min(0.12, state.time / 220);
    if (state.spawnCount % 5 === 0 || Math.random() < meteorChance) {
      type = "meteor";
    }
    if (type === "meteor" && state.lastWasMeteor) type = "star";
    if (type === "star" && state.starsSinceGold >= 10) {
      type = "gold";
      state.starsSinceGold = 0;
    } else if (type === "star") {
      state.starsSinceGold += 1;
    }
    state.lastWasMeteor = type === "meteor";

    var radius = type === "meteor" ? 17 : type === "gold" ? 20 : 15;
    var x = radius + 26 + Math.random() * Math.max(20, view.w - (radius + 26) * 2);
    var baseSpeed = 145 + Math.min(190, state.time * 2.3) + Math.random() * 55;
    state.objects.push({
      type: type,
      x: x,
      y: -36,
      r: radius,
      vy: type === "meteor" ? baseSpeed * 1.08 : type === "gold" ? baseSpeed * 0.92 : baseSpeed,
      vx: type === "meteor" ? (Math.random() - 0.5) * 25 : 0,
      spin: type === "meteor" ? (Math.random() - 0.5) * 3.5 : (Math.random() - 0.5) * 2,
      angle: Math.random() * Math.PI,
      swayOffset: Math.random() * Math.PI * 2
    });

    var speedFactor = Math.max(0.34, 0.8 - state.time * 0.007 - state.score * 0.0006);
    state.spawnTimer = speedFactor * (0.9 + Math.random() * 0.22);
  }

  function catchObject(object) {
    state.combo += 1;
    state.catches += 1;
    state.multiplier = 1 + Math.min(4, Math.floor(state.combo / 5));
    var base = object.type === "gold" ? 5 : 1;
    var gain = base * state.multiplier;
    state.score += gain;
    var color = object.type === "gold" ? "#ffb53d" : "#ffc947";
    addBurst(object.x, object.y, object.type === "gold" ? ["#ffc947", "#fff8eb", "#ff6f61"] : ["#ffc947", "#fff8eb", "#35cdbb"], object.type === "gold" ? 24 : 12, object.type === "gold" ? 230 : 150, "spark");
    addFloater(object.x, object.y - 10, "+" + gain, color);
    window.Arcade.sound.play("pickup");
    if (object.type === "gold") window.Arcade.vibrate(18);
    setHud();
  }

  function hitMeteor(object) {
    state.lives -= 1;
    state.combo = 0;
    state.multiplier = 1;
    state.invuln = 1.25;
    state.shake = 14;
    state.flash = 0.36;
    addBurst(object.x, state.player.y - 30, ["#ff6f61", "#7a2b2b", "#ffc947", "#fff8eb"], 22, 210, "circle");
    setHud();
    window.Arcade.sound.play("hurt");
    window.Arcade.vibrate([55, 40, 80]);
    if (state.lives <= 0) window.setTimeout(endRun, 120);
  }

  function update(dt) {
    state.time += dt;
    state.invuln = Math.max(0, state.invuln - dt);
    state.shake = Math.max(0, state.shake - state.shake * 8 * dt - 2 * dt);
    state.flash = Math.max(0, state.flash - dt);

    var keyboardSpeed = 680;
    if (input.left) {
      state.player.targetX -= keyboardSpeed * dt;
      state.player.x = state.player.targetX;
    } else if (input.right) {
      state.player.targetX += keyboardSpeed * dt;
      state.player.x = state.player.targetX;
    } else {
      state.player.x += (state.player.targetX - state.player.x) * Math.min(1, dt * 19);
    }
    state.player.targetX = clamp(state.player.targetX, 48, view.w - 48);
    state.player.x = clamp(state.player.x, 48, view.w - 48);

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) spawnObject();

    var basketTop = state.player.y - 28;
    var basketBottom = state.player.y + 25;
    state.objects = state.objects.filter(function (object) {
      object.y += object.vy * dt;
      object.x += object.vx * dt;
      object.angle += object.spin * dt;
      if (object.type === "star") {
        object.x += Math.sin(state.time * 2.6 + object.swayOffset) * 18 * dt;
      }
      object.x = clamp(object.x, object.r, view.w - object.r);

      var inBasketX = Math.abs(object.x - state.player.x) < 45 + object.r * 0.35;
      var inBasketY = object.y + object.r > basketTop && object.y - object.r < basketBottom;
      if (inBasketX && inBasketY) {
        if (object.type === "meteor") {
          if (state.invuln <= 0) hitMeteor(object);
          return false;
        }
        catchObject(object);
        return false;
      }
      if (object.y - object.r > view.h + 24) {
        if (object.type !== "meteor" && state.combo > 0) {
          state.combo = 0;
          state.multiplier = 1;
          setHud();
        }
        return false;
      }
      return true;
    });

    state.particles.forEach(function (particle) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 160 * dt;
      particle.vx -= particle.vx * 1.8 * dt;
      particle.angle += particle.spin * dt;
    });
    state.particles = state.particles.filter(function (particle) { return particle.life > 0; });

    state.floaters.forEach(function (floater) {
      floater.life -= dt;
      floater.y -= 45 * dt;
    });
    state.floaters = state.floaters.filter(function (floater) { return floater.life > 0; });
  }

  function starPath(ctx, x, y, outer, inner, points, rotation) {
    ctx.beginPath();
    for (var i = 0; i < points * 2; i += 1) {
      var radius = i % 2 === 0 ? outer : inner;
      var angle = rotation + (i * Math.PI) / points;
      var px = x + Math.cos(angle) * radius;
      var py = y + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawCloud(ctx, x, y, scale, alpha, color) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color || "#fffdf8";
    ctx.beginPath();
    ctx.ellipse(x, y, 64 * scale, 24 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 44 * scale, y + 6 * scale, 34 * scale, 19 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 42 * scale, y + 7 * scale, 40 * scale, 20 * scale, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 8 * scale, y - 14 * scale, 33 * scale, 24 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSky(now) {
    var ctx = view.ctx;
    var sky = ctx.createLinearGradient(0, 0, 0, view.h);
    sky.addColorStop(0, "#91cdff");
    sky.addColorStop(0.46, "#cdeaff");
    sky.addColorStop(0.78, "#f6f4dc");
    sky.addColorStop(1, "#fff2ce");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, view.w, view.h);

    var sunX = view.w * 0.83;
    var sunY = Math.max(72, view.h * 0.13);
    var sunGlow = ctx.createRadialGradient(sunX, sunY, 5, sunX, sunY, Math.min(view.w, view.h) * 0.25);
    sunGlow.addColorStop(0, "rgba(255,248,235,0.95)");
    sunGlow.addColorStop(0.2, "rgba(255,226,132,0.7)");
    sunGlow.addColorStop(1, "rgba(255,201,71,0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, Math.min(view.w, view.h) * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff4b8";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,253,248,0.7)";
    for (var i = 0; i < 28; i += 1) {
      var x = ((i * 191 + 73) % 997) / 997 * view.w;
      var y = 38 + ((i * 113 + 41) % 400) / 400 * Math.min(view.h * 0.52, 380);
      var twinkle = 0.35 + (Math.sin(now * 1.7 + i * 1.4) + 1) * 0.24;
      ctx.globalAlpha = twinkle;
      ctx.beginPath();
      ctx.arc(x, y, i % 5 === 0 ? 2.4 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    var drift = (now * 7) % (view.w + 300);
    drawCloud(ctx, drift - 120, view.h * 0.18, 0.85, 0.52);
    drawCloud(ctx, view.w - drift * 0.45 + 60, view.h * 0.31, 1.1, 0.42);
    drawCloud(ctx, drift * 0.55 - 60, view.h * 0.43, 0.68, 0.36);
    drawCloud(ctx, view.w * 0.72, view.h * 0.38, 0.5, 0.24);
    drawCloud(ctx, view.w * 0.16, view.h * 0.31, 0.62, 0.28);
    drawCloud(ctx, view.w * 0.28, view.h * 0.55, 1.25, 0.2);

    ctx.save();
    ctx.strokeStyle = "rgba(50,88,130,0.24)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (var bird = 0; bird < 3; bird += 1) {
      var birdX = view.w * (0.18 + bird * 0.055) + Math.sin(now * 0.6 + bird) * 8;
      var birdY = view.h * 0.26 + bird * 13 + Math.sin(now * 1.2 + bird) * 3;
      ctx.beginPath();
      ctx.moveTo(birdX - 7, birdY);
      ctx.quadraticCurveTo(birdX - 3, birdY - 5, birdX, birdY);
      ctx.quadraticCurveTo(birdX + 3, birdY - 5, birdX + 7, birdY);
      ctx.stroke();
    }
    ctx.restore();

    var bankY = view.h - 4;
    drawCloud(ctx, view.w * 0.15, bankY, 1.8, 0.92, "#fffdf8");
    drawCloud(ctx, view.w * 0.52, bankY + 12, 2.2, 0.97, "#fffdf8");
    drawCloud(ctx, view.w * 0.9, bankY, 1.7, 0.9, "#fffdf8");
    drawCloud(ctx, view.w * 0.32, bankY + 24, 2.4, 0.6, "#f2e8d8");
    drawCloud(ctx, view.w * 0.78, bankY + 30, 2.6, 0.46, "#f2e8d8");
  }

  function drawStarberry(object, now) {
    var ctx = view.ctx;
    ctx.save();
    ctx.translate(object.x, object.y);
    ctx.rotate(object.angle);
    var pulse = 0.88 + Math.sin(now * 5 + object.swayOffset) * 0.12;
    var glowRadius = object.r * (object.type === "gold" ? 2.8 : 2.2);
    var glow = ctx.createRadialGradient(0, 0, 2, 0, 0, glowRadius);
    glow.addColorStop(0, object.type === "gold" ? "rgba(255,248,235,0.9)" : "rgba(255,248,235,0.65)");
    glow.addColorStop(0.4, "rgba(255,201,71,0.38)");
    glow.addColorStop(1, "rgba(255,201,71,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    starPath(ctx, 0, 0, object.r * 1.08 * pulse, object.r * 0.52, 5, -Math.PI / 2);
    ctx.fillStyle = object.type === "gold" ? "#ffc947" : "#ffe078";
    ctx.strokeStyle = "rgba(92,63,4,0.8)";
    ctx.lineWidth = 2.2;
    ctx.fill();
    ctx.stroke();

    starPath(ctx, -1, -1, object.r * 0.62, object.r * 0.3, 5, -Math.PI / 2);
    ctx.fillStyle = "#fff8eb";
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    ctx.arc(-object.r * 0.18, -object.r * 0.22, object.r * 0.16, 0, Math.PI * 2);
    ctx.fill();

    if (object.type === "gold") {
      ctx.strokeStyle = "rgba(255,248,235,0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, object.r * 1.5, now * 2, now * 2 + Math.PI * 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMeteor(object, now) {
    var ctx = view.ctx;
    ctx.save();
    ctx.translate(object.x, object.y);
    ctx.rotate(object.angle);

    var trail = ctx.createLinearGradient(0, -object.r * 4.5, 0, object.r);
    trail.addColorStop(0, "rgba(255,111,97,0)");
    trail.addColorStop(0.65, "rgba(255,111,97,0.3)");
    trail.addColorStop(1, "rgba(255,201,71,0.7)");
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(-object.r * 0.65, object.r * 0.2);
    ctx.lineTo(0, -object.r * 4.6);
    ctx.lineTo(object.r * 0.65, object.r * 0.2);
    ctx.closePath();
    ctx.fill();

    var fire = ctx.createRadialGradient(0, -object.r * 0.3, 2, 0, 0, object.r * 1.5);
    fire.addColorStop(0, "rgba(255,248,235,0.6)");
    fire.addColorStop(0.35, "rgba(255,201,71,0.38)");
    fire.addColorStop(1, "rgba(255,111,97,0)");
    ctx.fillStyle = fire;
    ctx.beginPath();
    ctx.arc(0, 0, object.r * 1.5, 0, Math.PI * 2);
    ctx.fill();

    var rock = ctx.createLinearGradient(-object.r, -object.r, object.r, object.r);
    rock.addColorStop(0, "#ff8679");
    rock.addColorStop(0.6, "#d95a50");
    rock.addColorStop(1, "#8e3d38");
    ctx.fillStyle = rock;
    ctx.strokeStyle = "#592522";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (var i = 0; i < 8; i += 1) {
      var angle = (i / 8) * Math.PI * 2;
      var radius = object.r * (i % 2 === 0 ? 1 : 0.84);
      var px = Math.cos(angle) * radius;
      var py = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(89,37,34,0.55)";
    ctx.beginPath();
    ctx.arc(-5, -2, 4.4, 0, Math.PI * 2);
    ctx.arc(6, 6, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,201,71,0.8)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, 8);
    ctx.lineTo(-4, 3);
    ctx.stroke();
    ctx.restore();
  }

  function drawBasket(now) {
    var ctx = view.ctx;
    var player = state.player;
    var blink = state.invuln > 0 && Math.floor(now * 16) % 2 === 0;
    var bob = Math.sin(now * 3.2) * 3;
    ctx.save();
    ctx.globalAlpha = blink ? 0.44 : 1;
    ctx.translate(player.x, player.y + bob);

    if (state.multiplier >= 3) {
      var aura = ctx.createRadialGradient(0, 0, 20, 0, 0, 78);
      aura.addColorStop(0, "rgba(255,201,71,0.22)");
      aura.addColorStop(1, "rgba(255,201,71,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 78, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(49,72,117,0.18)";
    ctx.beginPath();
    ctx.ellipse(0, 26, 45, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#35cdbb";
    ctx.strokeStyle = "#0f6c64";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(-27, 24, 12, 8, -0.15, 0, Math.PI * 2);
    ctx.ellipse(27, 24, 12, 8, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    var basket = ctx.createLinearGradient(0, -18, 0, 26);
    basket.addColorStop(0, "#ff8b78");
    basket.addColorStop(1, "#e9564e");
    ctx.fillStyle = basket;
    ctx.strokeStyle = "#1b2640";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-42, -16);
    ctx.lineTo(-30, 24);
    ctx.quadraticCurveTo(0, 32, 30, 24);
    ctx.lineTo(42, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(94,36,29,0.35)";
    ctx.lineWidth = 2;
    for (var i = -28; i <= 28; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, -10);
      ctx.lineTo(i * 0.74, 24);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-37, 1);
    ctx.quadraticCurveTo(0, 11, 37, 1);
    ctx.stroke();

    ctx.fillStyle = "#ffc947";
    ctx.strokeStyle = "#1b2640";
    ctx.lineWidth = 3;
    roundRect(ctx, -45, -25, 90, 15, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255,248,235,0.56)";
    roundRect(ctx, -31, -22, 20, 4, 2);
    ctx.fill();

    ctx.strokeStyle = "#1b2640";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -24, 30, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.strokeStyle = "#35cdbb";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -24, 30, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    ctx.fillStyle = "#fff8eb";
    ctx.beginPath();
    ctx.arc(0, -52, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1b2640";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawParticles() {
    var ctx = view.ctx;
    state.particles.forEach(function (particle) {
      var alpha = Math.max(0, Math.min(1, particle.life / particle.max));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.angle);
      if (particle.shape === "spark") {
        starPath(ctx, 0, 0, particle.size * 1.9, particle.size * 0.66, 4, 0);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, particle.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  function drawFloaters() {
    var ctx = view.ctx;
    state.floaters.forEach(function (floater) {
      var alpha = Math.max(0, floater.life / floater.max);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = floater.color;
      ctx.strokeStyle = "rgba(27,38,64,0.4)";
      ctx.lineWidth = 3;
      ctx.font = "900 20px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.strokeText(floater.text, floater.x, floater.y);
      ctx.fillText(floater.text, floater.x, floater.y);
      ctx.restore();
    });
  }

  function render(now) {
    var ctx = view.ctx;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    var shakeX = state.shake > 0.2 ? (Math.random() * 2 - 1) * state.shake : 0;
    var shakeY = state.shake > 0.2 ? (Math.random() * 2 - 1) * state.shake : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);
    drawSky(now);

    state.objects.forEach(function (object) {
      if (object.type === "meteor") drawMeteor(object, now);
      else drawStarberry(object, now);
    });

    drawBasket(now);
    drawParticles();
    drawFloaters();
    ctx.restore();

    var vignette = ctx.createRadialGradient(view.w / 2, view.h * 0.45, Math.min(view.w, view.h) * 0.4, view.w / 2, view.h * 0.45, Math.max(view.w, view.h) * 0.78);
    vignette.addColorStop(0, "rgba(27,38,64,0)");
    vignette.addColorStop(1, "rgba(56,92,138,0.12)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, view.w, view.h);

    if (state.flash > 0) {
      var flash = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.2, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.72);
      flash.addColorStop(0, "rgba(255,111,97,0)");
      flash.addColorStop(1, "rgba(255,80,70," + (state.flash * 0.52) + ")");
      ctx.fillStyle = flash;
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  window.addEventListener("keydown", function (event) {
    if (event.code === "KeyP" || event.code === "Escape") {
      if (state.phase === "running") {
        event.preventDefault();
        if (state.paused) resumeGame();
        else pauseGame();
      }
      return;
    }
    if (state.phase !== "running" || state.paused) return;
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      input.left = true;
      event.preventDefault();
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      input.right = true;
      event.preventDefault();
    }
  });

  window.addEventListener("keyup", function (event) {
    if (event.code === "ArrowLeft" || event.code === "KeyA") input.left = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") input.right = false;
  });

  window.addEventListener("blur", function () {
    input.left = false;
    input.right = false;
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state.phase === "running" && !state.paused) pauseGame();
  });

  function moveFromPointer(event) {
    if (state.phase !== "running" || state.paused) return;
    var rect = canvas.getBoundingClientRect();
    var x = event.clientX - rect.left;
    state.player.targetX = clamp(x, 48, view.w - 48);
  }

  canvas.addEventListener("pointermove", moveFromPointer);
  canvas.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    moveFromPointer(event);
  });

  startButton.addEventListener("click", startRun);
  document.getElementById("orbitRetry").addEventListener("click", startRun);
  document.getElementById("orbitPauseButton").addEventListener("click", pauseGame);
  document.getElementById("orbitResume").addEventListener("click", resumeGame);
  document.getElementById("orbitRestart").addEventListener("click", startRun);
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
    var dt = clamp(delta, 0, 0.04);
    if (state.phase === "running" && !state.paused) update(dt);
    render(timestamp / 1000);
    window.requestAnimationFrame(loop);
  }

  resizeCanvas();
  state.player.x = view.w / 2;
  state.player.targetX = view.w / 2;
  setHud();
  refreshBest();
  showStart();
  window.addEventListener("resize", resizeCanvas);
  if (window.ResizeObserver) {
    new ResizeObserver(resizeCanvas).observe(stage);
  }
  window.addEventListener("orientationchange", function () {
    window.setTimeout(resizeCanvas, 180);
  });
  window.requestAnimationFrame(loop);
})();
