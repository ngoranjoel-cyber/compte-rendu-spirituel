/* Calculs des espaces (prière, évangélisation, jeûne, assemblée, formation). Usage : node --test tests/ */
const test = require("node:test");
const assert = require("node:assert");
const L = require("../web/espaces.js").logique;

test("dates", () => {
  assert.strictEqual(L.ecart("2026-12-01", "2026-12-03"), 2);
  assert.strictEqual(L.ecart("2026-10-24", "2026-11-03"), 10);     // passage à l'heure d'hiver
  assert.strictEqual(L.ajouterJours("2026-12-30", 3), "2027-01-02");
  assert.strictEqual(L.lundi("2026-12-03"), "2026-11-30");          // jeudi → lundi
  assert.strictEqual(L.lundi("2026-12-06"), "2026-11-30");          // dimanche → lundi d'avant
  assert.strictEqual(L.dansLaSemaine("2026-12-03", 0), "2026-12-06");
  assert.strictEqual(L.dansLaSemaine("2026-12-03", 1), "2026-11-30");
});

test("prière", () => {
  const P = L.priere({ sujets: [{ titre: "a", debut: "2026-01-01" }, { titre: "b", exauce: "2026-11-02" }, { titre: "c", exauce: "2025-05-01" }], personnes: [{ nom: "x" }] });
  assert.deepStrictEqual(L.statsPriere(P, "2026-12-03"), { enCours: 1, exauces: 2, exaucesAn: 1, personnes: 1 });
  assert.deepStrictEqual(L.priere(null), { sujets: [], personnes: [], journal: {} });
  const J = L.prieresJours(L.priere({ journal: { "2026-12-03": 2, "2026-12-01": 1 } }), "2026-12-03", 3);
  assert.deepStrictEqual(J.map(x => x.n), [1, 0, 2]);
  assert.deepStrictEqual(L.derniersMois("2026-01-15", 3, c => c.length).map(x => x.cle), ["2025-11", "2025-12", "2026-01"]);
});

test("évangélisation", () => {
  const E = L.evangelisation({ ames: [
    { nom: "a", rencontre: "2026-12-01", relance: "2026-12-01", etape: 0 },
    { nom: "b", rencontre: "2026-11-20", relance: "2026-12-09", etape: 1 },
    { nom: "c", rencontre: "2026-12-02", relance: "2026-12-11", etape: 0 },
    { nom: "d", rencontre: "2026-12-02", relance: "2026-12-04", etape: 3 }
  ] });
  assert.strictEqual(E.objectif, 10);
  assert.deepStrictEqual(L.aRelancer(E, "2026-12-03", 7).map(a => a.nom), ["a", "b"]);
  const S = L.statsEvang(E, "2026-12-03");
  assert.strictEqual(S.duMois, 3);
  assert.strictEqual(S.converties, 1);
  assert.deepStrictEqual(S.parEtape, [2, 1, 0, 1]);
});

test("jeûne", () => {
  const J = L.jeune({ enCours: { debut: "2026-12-03T06:00:00.000Z", fin: "2026-12-03T18:00:00.000Z", type: "Jeûne sec" } });
  assert.strictEqual(L.clore(J, Date.parse("2026-12-03T12:00:00Z")), false);
  assert.ok(J.enCours);
  assert.strictEqual(L.clore(J, Date.parse("2026-12-03T19:00:00Z")), true);
  assert.strictEqual(J.enCours, null);
  assert.strictEqual(J.historique.length, 1);
  const S = L.statsJeune(J, "2026-12-03");
  assert.strictEqual(S.duMois, 1);
  assert.strictEqual(S.heuresMois, 12);
  const A = L.avancementProgramme({ debut: "2026-12-01", jours: 21, faits: [0, 1, 40] }, "2026-12-03");
  assert.deepStrictEqual(A, { jours: 21, faits: 2, jourActuel: 3 });
  assert.strictEqual(L.avancementProgramme({ debut: "2026-12-10", jours: 7, faits: [] }, "2026-12-03").jourActuel, 0);
});

test("assemblée", () => {
  const A = L.assemblee({ reunions: [
    { id: "c", titre: "Culte", jour: 0, heure: "09:00" },
    { id: "e", titre: "Étude", jour: 3, heure: "18:30" },
    { id: "p", titre: "Prière", jour: 4, heure: "18:00" }
  ], presences: { "2026-12-02": ["e"], "2026-11-29": ["c"] } });
  assert.deepStrictEqual(L.trierReunions(A.reunions).map(r => r.id), ["e", "p", "c"]);   // lundi d'abord, dimanche en dernier
  let P = L.prochaineReunion(A, "2026-12-03", "12:00");                                    // jeudi midi
  assert.strictEqual(P.reunion.id, "p"); assert.strictEqual(P.dans, 0);
  P = L.prochaineReunion(A, "2026-12-03", "19:00");                                        // jeudi soir : la prière est passée
  assert.strictEqual(P.reunion.id, "c"); assert.strictEqual(P.date, "2026-12-06"); assert.strictEqual(P.dans, 3);
  const M = L.presenceMois(A, "2026-12-03");                                               // 1er → 3 décembre
  assert.strictEqual(M.prevu, 2);    // mercredi 2 et jeudi 3 (le dimanche 29 est en novembre)
  assert.strictEqual(M.venu, 1);
  assert.strictEqual(M.taux, 0.5);
  assert.strictEqual(L.prochaineReunion(L.assemblee({}), "2026-12-03", "12:00"), null);
});

test("formation", () => {
  const F = L.formation({ livres: [{ titre: "a", fini: "2026-11-01" }, { titre: "b" }], enseignements: [{ fait: "x" }, {}], notes: [{}] });
  assert.deepStrictEqual(L.statsFormation(F), { enCours: 1, lus: 1, ecoutes: 1, aEcouter: 1, notes: 1 });
  assert.strictEqual(L.lienSur("https://exemple.org/a"), "https://exemple.org/a");
  assert.strictEqual(L.lienSur("javascript:alert(1)"), "");
  assert.strictEqual(L.lienSur("http://a b"), "");
});
