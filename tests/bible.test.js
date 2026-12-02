/* Lecture de la Bible en un an (rapport.js : bibleAn) et bilan sur une autre durée qu'une semaine. */
const test = require("node:test");
const assert = require("node:assert");
const RP = require("../web/rapport.js");

test("1 189 chapitres, 4 par jour pour une année entière", () => {
  const b = RP.bibleAn(0, 2026, new Date(2026, 0, 1));
  assert.strictEqual(b.total, 1189);
  assert.strictEqual(b.restants, 365);
  assert.strictEqual(b.parJour, 4);          // 1189 / 365 = 3,26 → 4
  assert.strictEqual(b.enRetard, false);     // le 1er janvier, personne n'est en retard
});

test("rythme pour finir le 31 décembre, aujourd'hui compris", () => {
  const b = RP.bibleAn(312, 2026, new Date(2026, 11, 2));
  assert.strictEqual(b.restants, 30);        // du 2 au 31 décembre
  assert.strictEqual(b.reste, 877);
  assert.strictEqual(b.parJour, 30);         // 877 / 30 = 29,2 → 30
  assert.strictEqual(b.enRetard, true);
});

test("dans les temps, fin prévue avant le 31 décembre", () => {
  const b = RP.bibleAn(600, 2026, new Date(2026, 6, 1));
  assert.strictEqual(b.enRetard, false);
  assert.strictEqual(b.parJour, 4);
  assert.ok(b.finPrevue < new Date(2026, 11, 31));
});

test("Bible terminée, année passée", () => {
  assert.strictEqual(RP.bibleAn(1200, 2026, new Date(2026, 5, 1)).termine, true);
  assert.strictEqual(RP.bibleAn(1200, 2026, new Date(2026, 5, 1)).parJour, 0);
  const p = RP.bibleAn(900, 2025, new Date(2026, 11, 2));
  assert.strictEqual(p.restants, 0);
  assert.strictEqual(p.parJour, null);
  assert.strictEqual(p.reste, 289);
});

test("bilan d'un mois : objectifs ramenés au nombre de jours", () => {
  const b = RP.bilanSemaine([{ moi: 60, chapitres: 3 }], {}, 30);
  assert.deepStrictEqual(b.lignes.map((l) => l.objectif), ["30:00", "90", "30", "4:17", "4"]);
  assert.deepStrictEqual(RP.bilanSemaine([{ moi: 60 }], {}).lignes.map((l) => l.objectif), ["7:00", "21", "7", "1:00", "1"]);
});

test("plan de lecture : 1, 2, 3, 4 ou 6 mois, toute la Bible sans trou ni doublon", () => {
  for (const m of [1, 2, 3, 4, 6]) {
    const p = RP.planBible(m, new Date(2026, 11, 2), "at");
    const nb = p.jours.map((j) => j.nb);
    assert.strictEqual(nb.reduce((a, b) => a + b, 0), 1189);
    assert.ok(Math.max(...nb) - Math.min(...nb) <= 1);          // répartition égale à un chapitre près
    p.jours.forEach((j, i) => { if (i) assert.strictEqual(j.de, p.jours[i - 1].a); });
  }
  assert.strictEqual(RP.planBible(3, new Date(2026, 11, 2), "at").jours.length, 90);   // 2 déc. → 1er mars
});

test("plan de lecture : ordre Ancien ou Nouveau Testament d'abord", () => {
  const at = RP.planBible(1, new Date(2026, 0, 1), "at"), nt = RP.planBible(1, new Date(2026, 0, 1), "nt");
  assert.deepStrictEqual(at.jours[0].parties[0], { livre: 0, nom: "Genèse", de: 1, a: 38 });
  assert.strictEqual(nt.jours[0].parties[0].nom, "Matthieu");
  assert.strictEqual(nt.jours[nt.jours.length - 1].parties.slice(-1)[0].nom, "Malachie");
  assert.strictEqual(at.jours[at.jours.length - 1].parties.slice(-1)[0].a, 22);       // Apocalypse 22
});
