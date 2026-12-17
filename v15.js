(function () {
  'use strict';

  function buildV15(rows, done, skipped, moves, links, races, cutoff) {
    const base = '2026-12-21';
    const day = (d, n) => new Date(
      Date.parse(d + 'T12:00:00Z') + n * 86400000
    ).toISOString().slice(0, 10);

    const diff = (a, b) => Math.round(
      (Date.parse(a + 'T12:00:00Z') -
       Date.parse(b + 'T12:00:00Z')) / 86400000
    );

    const week = d => day(d,
      -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7)
    );

    const protectedIds = new Set([
      ...Object.keys(done),
      ...Object.keys(skipped),
      ...Object.keys(moves),
      ...Object.values(links)
    ]);

    const can = x =>
      x.Date >= cutoff &&
      !protectedIds.has(x.WorkoutID) &&
      ['Swim', 'Run'].includes(x.Sport) &&
      (!x.Status || x.Status === 'Planned');

    const out = rows.map(x => ({ ...x }));
    const groups = new Map();

    for (const x of out) {
      const w = week(x.Date);
      if (!groups.has(w)) groups.set(w, []);
      groups.get(w).push(x);
    }

    const write = (x, changes) => {
      if (can(x)) Object.assign(x, changes);
    };

    function swim(x, title, blocks, target) {
      const meters = blocks.reduce((a, b) => a + b[0], 0);

      write(x, {
        Session: title,
        Duration_min: String(Math.ceil(meters / 100 * 2.35)),
        Distance_km: String(meters / 1000),
        Target: target,
        PlannedNotes: blocks.map(
          ([m, t]) => m + ' m: ' + t
        ).join(' | ') + ' | Gesamt: ' + meters + ' m.'
      });
    }

    function optional(x) {
      swim(x, 'Optional · Wassergefühl', [
        [300, 'locker einschwimmen'],
        [300, '6×50 m Technik, je 15 s Pause'],
        [700, '7×100 m locker, 1:55–2:10/100 m, je 15 s Pause'],
        [200, 'locker ausschwimmen']
      ], 'Optional, nur gut erholt; RPE 2–3/10; keine Pflicht.');
    }

    function easyRun(x, km) {
      write(x, {
        Session: 'Langer lockerer Lauf',
        Distance_km: String(km),
        Duration_min: String(Math.round(km * 6.875)),
        Target: 'Sprechtempo, RPE 2–3/10; Pace nach Gefühl',
        PlannedNotes: km + ' km durchgehend locker. Dauer geschätzt bei 6:45–7:00 min/km; bei Ermüdung verkürzen, keine Endbeschleunigung.'
      });
    }

    const series = [
      '3×500 m',
      '5×300 m',
      '2×(400 + 200 + 150 m)',
      '3×(300 + 150 + 50 m)',
      '5×(200 + 100 m)',
      '3×(250 + 150 + 100 m)',
      '600 + 2×300 + 3×100 m'
    ];

    const drills = [
      '4×50 m Flossen: Wasserlage / Seitlage',
      '4×50 m Pullbuoy: langer Zug',
      '4×50 m Brett: lockerer Beinschlag',
      '4×50 m kleine Paddles: sauberer Zug, ohne Kraft erzwingen'
    ];

    const quality = [
      [[8, 30, 90], [8, 60, 60], [6, 120, 120]],
      [[6, 180, 120], [4, 300, 120], [3, 420, 180]],
      [[8, 60, 60], [5, 240, 120], [3, 480, 180]],
      [[6, 120, 90], [4, 360, 120], [3, 600, 180]]
    ];

    const t = s => s % 60 === 0
      ? s / 60 + ' min'
      : s + ' s';

    for (const [w, g] of groups) {
      if (w < base || day(w, 6) < cutoff) continue;

      const k = Math.max(0, Math.floor(diff(w, base) / 7));
      const recovery = k % 4 === 3;

      const low =
        g.some(x => /taper|recovery/i.test(x.Phase)) ||
        races.some(r =>
          r.date >= day(w, -3) && r.date <= day(w, 8)
        );

      const swims = g.filter(x => x.Sport === 'Swim')
        .sort((a, b) => a.Date.localeCompare(b.Date));

      if (swims.length >= 3 && !low) {
        optional(swims[0]);
      } else if (swims.length >= 3 && low) {
        write(swims[0], {
          Session: 'Optional · ' + swims[0].Session,
          Target: 'Optional, nur gut erholt. ' + swims[0].Target
        });
      }

      if (!low && swims.length >= 2) {
        const extra = recovery ? 0 :
          Math.min(700, Math.floor(k / 6) * 100 + 100 * (k >= 20));

        const techExtra = recovery ? 0 :
          Math.min(400, Math.floor(k / 8) * 100);

        const mainTech = [
          '8×100 m',
          '4×200 m',
          '2×(200 + 2×100 m)',
          '4×(150 + 50 m)'
        ][k % 4];

        const longBlocks = [
          [300, 'locker einschwimmen, 1:55–2:10/100 m'],
          [200, '4×50 m Technik, ohne Hilfsmittel, je 15 s Pause'],
          [1500, series[k % series.length] +
            ' Ausdauer, 1:50–2:00/100 m, je 20–30 s Pause']
        ];

        if (extra > 0) {
          longBlocks.push([
            extra,
            extra / 100 + '×100 m ruhig und gleichmäßig, je 15–20 s Pause'
          ]);
        }

        longBlocks.push(
          [300, recovery ?
            '6×50 m locker mit sauberem Zug' :
            '3×100 m zügig, etwa 1:40–1:45/100 m, je 25–30 s Pause'],
          [200, 'locker ausschwimmen']
        );

        const tech = [
          [300, 'locker einschwimmen'],
          [400, '8×50 m Technik (4×50 m ohne Material, ' +
            drills[k % 4] + '), je 15–20 s Pause'],
          [800, mainTech +
            ' Kraul kontrolliert 1:48–2:00/100 m, je 20 s Pause']
        ];

        if (techExtra > 0) {
          tech.push([
            techExtra,
            techExtra / 100 + '×100 m ruhige Ausdauer, je 15 s Pause'
          ]);
        }

        tech.push(
          [100, recovery ?
            '2×50 m locker' :
            '2×50 m progressiv, nicht maximal'],
          [200, 'locker ausschwimmen']
        );

        swim(swims[swims.length - 2],
          'Technik & Tempogefühl',
          tech,
          'RPE 3–6/10, Technik vor Tempo'
        );

        swim(swims[swims.length - 1],
          'Lange Schwimmeinheit · Ausdauer',
          longBlocks,
          'RPE 3–5/10, kurze zügige Abschnitte max. 7/10; Pace als Richtwert'
        );
      }

      if (low) continue;

      const runs = g.filter(x => x.Sport === 'Run');

      const long = runs.find(x =>
        /LONG_RUN|lang(er|e[rs]?)? (lockerer |ruhiger )?lauf/i
          .test(x.WorkoutID + ' ' + x.Session)
      );

      let km = k <= 12
        ? 10 + Math.min(4, Math.floor(k / 2))
        : k <= 23
        ? 12 + Math.floor((k - 13) / 3)
        : k <= 29
        ? 12 + Math.floor((k - 24) / 2)
        : Math.min(19, 15 + Math.floor((k - 30) / 2));

      if (recovery) km = Math.max(10, km - 2);
      if (long) easyRun(long, km);

      const fast = runs.find(x =>
        x !== long && /intervall|tempo|schwelle/i.test(x.Session)
      );

      if (fast && !recovery) {
        const group = k <= 12 ? 0 :
          k <= 23 ? 1 : k <= 33 ? 2 : 3;

        const [n, a, b] = quality[group][k % 3];
        const mins = 22 + n * (a + b) / 60;

        write(fast, {
          Session: 'Laufintervalle · ' + n + ' × ' + t(a),
          Duration_min: String(mins),
          Distance_km: '',
          Target: 'Zügig und kontrolliert, RPE 6–8/10; keine maximalen Sprints',
          PlannedNotes: '12 min einlaufen; ' +
            n + '×' + t(a) + ' zügig / ' +
            t(b) + ' traben; 10 min auslaufen. ' +
            'Belastung gleichmäßig, bei Müdigkeit Wiederholungen reduzieren.'
        });
      } else if (fast && recovery) {
        write(fast, {
          Session: 'Lockerer Dauerlauf · Entlastung',
          Duration_min: '35',
          Distance_km: '5',
          Target: 'Sprechtempo, RPE 2–3/10',
          PlannedNotes: '35 min locker ohne Intervalle.'
        });
      }
    }

    return out;
  }

  // V15 wird erst nach manueller Bestätigung aktiviert.

  const settings = document.getElementById('settings');

  if (!settings || document.getElementById('v15Update')) return;

  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <b>Trainingsplan V15</b>
    <p class="sub">
      Zukünftige Lauf- und Schwimmeinheiten optimieren.
      Bisherige Aktivitäten, Zuordnungen und Einstellungen
      bleiben erhalten.
    </p>
    <button class="primary" id="v15Update">
      V15-Trainingsplan aktivieren
    </button>
    <p class="sub" id="v15Status"></p>
  `;

  settings.prepend(card);

  document.getElementById('v15Update').onclick = () => {
    const status = document.getElementById('v15Status');

    if (!Array.isArray(plan) || !plan.length) {
      status.textContent = 'Bitte warte, bis der Trainingsplan geladen ist.';
      return;
    }

    if (plan.some(x =>
      x.Session === 'Lange Schwimmeinheit · Ausdauer'
    )) {
      status.textContent = 'V15 ist bereits aktiviert.';
      return;
    }

    if (!confirm(
      'Hast du dein vollständiges Backup gespeichert? ' +
      'Nur zukünftige, offene Einheiten werden optimiert.'
    )) return;

    const original = plan;
    const customKey = 'triathlon_mobile_custom_plan_v9';
    const cacheKey = 'triathlon_mobile_plan_v1';

    let oldCustom, oldCache;
    let writing = false;

    try {
      oldCustom = localStorage.getItem(customKey);
      oldCache = localStorage.getItem(cacheKey);

      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);

      const cutoff = [
        '2026-12-21',
        localDateString(tomorrow)
      ].sort().pop();

      const updated = buildV15(
        original,
        done,
        skipped,
        moves,
        garminLinks,
        races,
        cutoff
      );

      const protectedIds = new Set([
        ...Object.keys(done),
        ...Object.keys(skipped),
        ...Object.keys(moves),
        ...Object.values(garminLinks)
      ]);

      const byId = new Map(
        updated.map(x => [x.WorkoutID, x])
      );

      if (updated.length !== original.length ||
          byId.size !== original.length) {
        throw new Error('Anzahl der Trainingseinheiten stimmt nicht.');
      }

      let changed = 0;

      for (const old of original) {
        const next = byId.get(old.WorkoutID);

        if (!next ||
            old.Date !== next.Date ||
            old.Sport !== next.Sport) {
          throw new Error('Workout-ID oder Datum verändert.');
        }

        const different =
          JSON.stringify(old) !== JSON.stringify(next);

        const fixed =
          old.Date < cutoff ||
          protectedIds.has(old.WorkoutID) ||
          !['Swim', 'Run'].includes(old.Sport);

        if (fixed && different) {
          throw new Error('Geschützte Einheit verändert.');
        }

        if (different) changed++;
      }

      if (!changed) {
        status.textContent = 'Keine offenen Einheiten zur Anpassung gefunden.';
        return;
      }

      const cols = Object.keys(original[0]);

      const csv = [
        cols.map(csvCell).join(','),
        ...updated.map(x =>
          cols.map(c => csvCell(x[c])).join(',')
        )
      ].join('\r\n');

      const check = parseCSV(csv);

      if (JSON.stringify(check) !== JSON.stringify(updated)) {
        throw new Error('CSV-Prüfung fehlgeschlagen.');
      }

      writing = true;
      localStorage.setItem(customKey, csv);
      load(csv);

      status.textContent =
        'V15 erfolgreich aktiviert! ' +
        changed + ' Einheiten optimiert. ' +
        'Alle Workout-IDs und bisherigen Zuordnungen erhalten.';

      document.getElementById('v15Update').disabled = true;

    } catch (error) {
      if (writing) {
        try {
          if (oldCustom === null) {
            localStorage.removeItem(customKey);
          } else {
            localStorage.setItem(customKey, oldCustom);
          }

          if (oldCache === null) {
            localStorage.removeItem(cacheKey);
          } else {
            localStorage.setItem(cacheKey, oldCache);
          }

          plan = original;
          render();

        } catch (restoreError) {
          status.textContent =
            'Bitte App schließen und vollständiges Backup bereithalten.';
          return;
        }
      }

      status.textContent =
        'Update abgebrochen: ' + error.message;
    }
  };
})();
