(function () {
  "use strict";

  var STORAGE_KEY = "brightsideArcade.records.v1";
  var SOUND_KEY = "brightsideArcade.sound";
  var DEFAULTS = {
    dungeon: { easy: null, normal: null, hard: null, last: "normal" },
    orbit: { best: 0, plays: 0 },
    echo: { best: null, plays: 0 }
  };

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULTS));
  }

  function readRecords() {
    var data = cloneDefaults();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return data;
      var saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        if (saved.dungeon && typeof saved.dungeon === "object") {
          ["easy", "normal", "hard"].forEach(function (key) {
            if (typeof saved.dungeon[key] === "number" && saved.dungeon[key] > 0) {
              data.dungeon[key] = saved.dungeon[key];
            }
          });
          if (["easy", "normal", "hard"].indexOf(saved.dungeon.last) !== -1) {
            data.dungeon.last = saved.dungeon.last;
          }
        }
        if (saved.orbit && typeof saved.orbit === "object") {
          data.orbit.best = Math.max(0, Number(saved.orbit.best) || 0);
          data.orbit.plays = Math.max(0, Number(saved.orbit.plays) || 0);
        }
        if (saved.echo && typeof saved.echo === "object") {
          if (typeof saved.echo.best === "number" && saved.echo.best > 0) {
            data.echo.best = saved.echo.best;
          }
          data.echo.plays = Math.max(0, Number(saved.echo.plays) || 0);
        }
      }
    } catch (error) {
      return cloneDefaults();
    }
    return data;
  }

  function writeRecords(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      /* Storage can be unavailable in private mode. Records still work for this visit. */
    }
  }

  function updateRecords(mutator) {
    var data = readRecords();
    mutator(data);
    writeRecords(data);
    return data;
  }

  function setDungeonBest(difficulty, ms) {
    var isNew = false;
    var data = updateRecords(function (records) {
      var current = records.dungeon[difficulty];
      if (!current || ms < current) {
        records.dungeon[difficulty] = Math.round(ms);
        isNew = true;
      }
      records.dungeon.last = difficulty;
    });
    return { isNew: isNew, records: data };
  }

  function setOrbitBest(score) {
    var isNew = false;
    var data = updateRecords(function (records) {
      if (score > records.orbit.best) {
        records.orbit.best = score;
        isNew = true;
      }
      records.orbit.plays += 1;
    });
    return { isNew: isNew, records: data };
  }

  function setEchoBest(ms) {
    var isNew = false;
    var data = updateRecords(function (records) {
      if (!records.echo.best || ms < records.echo.best) {
        records.echo.best = Math.round(ms);
        isNew = true;
      }
      records.echo.plays += 1;
    });
    return { isNew: isNew, records: data };
  }

  function formatTime(ms, options) {
    if (typeof ms !== "number" || !isFinite(ms) || ms < 0) return "—";
    var tenths = Math.floor(ms / 100) % 10;
    var totalSeconds = Math.floor(ms / 1000);
    var seconds = totalSeconds % 60;
    var minutes = Math.floor(totalSeconds / 60);
    if (options && options.noTenths) {
      return minutes + ":" + String(seconds).padStart(2, "0");
    }
    return minutes + ":" + String(seconds).padStart(2, "0") + "." + tenths;
  }

  function formatScore(score) {
    return Math.max(0, Number(score) || 0).toLocaleString("en-US");
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function fitCanvas(canvas) {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var width = Math.max(1, Math.round(rect.width));
    var height = Math.max(1, Math.round(rect.height));
    var targetW = Math.round(width * dpr);
    var targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width: width, height: height, dpr: dpr, ctx: ctx };
  }

  function readSoundEnabled() {
    try {
      return localStorage.getItem(SOUND_KEY) !== "off";
    } catch (error) {
      return true;
    }
  }

  var audioContext = null;
  var soundEnabled = readSoundEnabled();

  function getAudioContext() {
    if (!audioContext) {
      var AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        audioContext = new AudioCtor();
      } catch (error) {
        return null;
      }
    }
    if (audioContext.state === "suspended") {
      audioContext.resume().catch(function () {});
    }
    return audioContext;
  }

  function tone(freq, duration, type, volume, endFreq, delay) {
    if (!soundEnabled) return;
    var ctx = getAudioContext();
    if (!ctx) return;
    var start = ctx.currentTime + (delay || 0);
    var oscillator = ctx.createOscillator();
    var gain = ctx.createGain();
    oscillator.type = type || "sine";
    oscillator.frequency.setValueAtTime(freq, start);
    if (endFreq) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume || 0.04, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  var SOUNDS = {
    ui: function () { tone(520, 0.08, "sine", 0.035, 660); },
    start: function () { tone(440, 0.12, "triangle", 0.05, 660); tone(660, 0.16, "sine", 0.04, 880, 0.1); },
    attack: function () { tone(540, 0.09, "sawtooth", 0.025, 180); },
    hit: function () { tone(160, 0.08, "square", 0.03, 90); },
    hurt: function () { tone(180, 0.22, "sawtooth", 0.04, 70); tone(90, 0.18, "triangle", 0.035, 50, 0.04); },
    pickup: function () { tone(740, 0.08, "sine", 0.035, 980); },
    portal: function () { tone(260, 0.2, "sine", 0.04, 520); tone(390, 0.24, "triangle", 0.03, 780, 0.1); },
    boss: function () { tone(120, 0.4, "sawtooth", 0.035, 70); tone(90, 0.5, "triangle", 0.03, 50, 0.1); },
    wrong: function () { tone(210, 0.16, "square", 0.03, 140); tone(140, 0.18, "square", 0.025, 100, 0.08); },
    victory: function () {
      [523, 659, 784, 1047].forEach(function (freq, index) {
        tone(freq, 0.24, "triangle", 0.045, freq * 1.02, index * 0.11);
      });
    },
    lose: function () {
      [330, 262, 196, 131].forEach(function (freq, index) {
        tone(freq, 0.28, "triangle", 0.04, freq * 0.96, index * 0.14);
      });
    },
    tile0: function () { tone(392, 0.2, "sine", 0.04, 392); },
    tile1: function () { tone(494, 0.2, "sine", 0.04, 494); },
    tile2: function () { tone(587, 0.2, "sine", 0.04, 587); },
    tile3: function () { tone(784, 0.2, "sine", 0.04, 784); }
  };

  function playSound(name) {
    if (!soundEnabled) return;
    var sound = SOUNDS[name];
    if (sound) sound();
  }

  function updateSoundButtons() {
    var buttons = document.querySelectorAll("[data-sound-toggle]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.classList.toggle("is-muted", !soundEnabled);
      button.setAttribute("aria-pressed", String(soundEnabled));
      button.setAttribute("aria-label", soundEnabled ? "Mute sound" : "Turn sound on");
      button.title = soundEnabled ? "Mute sound" : "Turn sound on";
    });
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    try {
      localStorage.setItem(SOUND_KEY, soundEnabled ? "on" : "off");
    } catch (error) {
      /* Ignore storage failures. */
    }
    updateSoundButtons();
    if (soundEnabled) playSound("ui");
    return soundEnabled;
  }

  function vibrate(pattern) {
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (error) { /* Ignore. */ }
    }
  }

  function confetti(container, colors) {
    if (!container) return;
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var palette = colors && colors.length ? colors : ["#ff6f61", "#ffc947", "#35cdbb", "#5b8def", "#9c7bf5", "#b8e85f"];
    var layer = document.createElement("div");
    layer.className = "confetti-layer";
    layer.setAttribute("aria-hidden", "true");
    container.appendChild(layer);
    var count = reduced ? 10 : 46;
    for (var i = 0; i < count; i += 1) {
      var piece = document.createElement("i");
      piece.style.left = Math.random() * 100 + "%";
      piece.style.background = palette[i % palette.length];
      piece.style.width = 6 + Math.random() * 8 + "px";
      piece.style.height = 8 + Math.random() * 10 + "px";
      piece.style.borderRadius = Math.random() > 0.55 ? "50%" : "2px";
      layer.appendChild(piece);
      if (piece.animate) {
        var drift = (Math.random() - 0.5) * 240;
        piece.animate(
          [
            { transform: "translate3d(0, -20px, 0) rotate(0deg)", opacity: 1 },
            { transform: "translate3d(" + drift + "px, " + (container.clientHeight + 60) + "px, 0) rotate(" + (Math.random() * 900 - 450) + "deg)", opacity: 0.9 }
          ],
          {
            duration: 1700 + Math.random() * 1200,
            delay: Math.random() * 300,
            easing: "cubic-bezier(.18,.72,.3,1)",
            fill: "forwards"
          }
        );
      }
    }
    window.setTimeout(function () {
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }, 3400);
  }

  function bindChrome() {
    updateSoundButtons();
    document.addEventListener("click", function (event) {
      var button = event.target.closest ? event.target.closest("[data-sound-toggle]") : null;
      if (button) {
        event.preventDefault();
        toggleSound();
      }
    });
  }

  window.Arcade = {
    records: {
      get: readRecords,
      update: updateRecords,
      setDungeonBest: setDungeonBest,
      setOrbitBest: setOrbitBest,
      setEchoBest: setEchoBest
    },
    formatTime: formatTime,
    formatScore: formatScore,
    clamp: clamp,
    fitCanvas: fitCanvas,
    sound: {
      play: playSound,
      toggle: toggleSound,
      isOn: function () { return soundEnabled; }
    },
    vibrate: vibrate,
    confetti: confetti
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindChrome);
  } else {
    bindChrome();
  }
})();
