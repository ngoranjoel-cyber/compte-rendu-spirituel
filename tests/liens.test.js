/* Messages et notifications : la série de jours de prière (web/liens.js). */
const test = require("node:test");
const assert = require("node:assert");
const L = require("../web/liens.js");

const AUJ = new Date(2026, 11, 9, 12);
function avec(jours) {
  const s = new Set(jours);
  return (d) => s.has(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"));
}

test("série : jours de suite jusqu'à aujourd'hui", () => {
  assert.strictEqual(L.serie(avec(["2026-12-07", "2026-12-08", "2026-12-09"]), AUJ), 3);
});
test("série : aujourd'hui pas encore rempli, on compte jusqu'à hier", () => {
  assert.strictEqual(L.serie(avec(["2026-12-06", "2026-12-07", "2026-12-08"]), AUJ), 3);
});
test("série : un trou remet à zéro", () => {
  assert.strictEqual(L.serie(avec(["2026-12-05", "2026-12-06", "2026-12-08", "2026-12-09"]), AUJ), 2);
  assert.strictEqual(L.serie(avec(["2026-12-01"]), AUJ), 0);
});
test("série : passe d'un mois et d'une année à l'autre", () => {
  const jours = [];
  for (let d = new Date(2025, 11, 25, 12); d <= new Date(2026, 0, 3, 12); d.setDate(d.getDate() + 1)) {
    jours.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"));
  }
  assert.strictEqual(L.serie(avec(jours), new Date(2026, 0, 3, 12)), 10);
});
test("série : limitée pour ne pas tourner sans fin", () => {
  assert.strictEqual(L.serie(() => true, AUJ, 50), 50);
});
test("serveur sans la mise à jour : reconnu", () => {
  assert.ok(L.absent({ code: "PGRST202" }));
  assert.ok(L.absent({ statut: 404 }));
  assert.ok(!L.absent({ code: "42501", statut: 403 }));
});
