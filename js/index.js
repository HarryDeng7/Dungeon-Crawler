(function () {
  "use strict";

  function hydrateRecords() {
    var records = window.Arcade.records.get();
    var bestDungeon = null;

    ["easy", "normal", "hard"].forEach(function (difficulty) {
      var value = records.dungeon[difficulty];
      var target = document.querySelector('[data-record="dungeon-' + difficulty + '"]');
      if (target) target.textContent = window.Arcade.formatTime(value);
      if (value && (!bestDungeon || value < bestDungeon.value)) {
        bestDungeon = { difficulty: difficulty, value: value };
      }
    });

    var summary = document.querySelector('[data-record="dungeon-summary"]');
    if (summary) {
      summary.textContent = bestDungeon
        ? bestDungeon.difficulty.charAt(0).toUpperCase() + bestDungeon.difficulty.slice(1) + " · " + window.Arcade.formatTime(bestDungeon.value)
        : "No clear yet";
    }

    var last = document.querySelector('[data-record="dungeon-last"]');
    if (last) {
      var lastDifficulty = records.dungeon.last;
      var lastValue = records.dungeon[lastDifficulty];
      if (!lastValue && bestDungeon) {
        lastDifficulty = bestDungeon.difficulty;
        lastValue = bestDungeon.value;
      }
      last.textContent = lastValue
        ? lastDifficulty.charAt(0).toUpperCase() + lastDifficulty.slice(1) + " " + window.Arcade.formatTime(lastValue)
        : "No clear yet";
    }

    var orbit = document.querySelectorAll('[data-record="orbit-best"]');
    Array.prototype.forEach.call(orbit, function (target) {
      target.textContent = window.Arcade.formatScore(records.orbit.best);
    });

    var echo = document.querySelectorAll('[data-record="echo-best"]');
    Array.prototype.forEach.call(echo, function (target) {
      var emptyValue = target.closest(".record-pill") ? "No clear yet" : "—";
      target.textContent = records.echo.best ? window.Arcade.formatTime(records.echo.best) : emptyValue;
    });
  }

  hydrateRecords();

  window.addEventListener("pageshow", function (event) {
    if (event.persisted) hydrateRecords();
  });
})();
