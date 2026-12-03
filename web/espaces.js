/* Les espaces personnels : carnet de prière, évangélisation, jeûne et consécration, vie de l'assemblée, lecture et formation.
   Chaque espace est un seul objet enregistré sous « espace/<nom> » (sur l'appareil, puis dans la table privée « espaces »).
   La partie « logique » (dates, calculs) ne touche pas à la page : elle est testée dans tests/espaces.test.js. */
(function (racine) {
  "use strict";

  /* ================= Logique ================= */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function cle(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function date(k) { var p = String(k || "").split("-"); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function valide(k) { return /^\d{4}-\d{2}-\d{2}$/.test(String(k || "")); }
  /* Nombre de jours de a à b (clés AAAA-MM-JJ). */
  function ecart(a, b) { return Math.round((date(b) - date(a)) / 864e5); }
  function ajouterJours(k, n) { var d = date(k); d.setDate(d.getDate() + n); return cle(d); }
  function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function liste(x) { return Array.isArray(x) ? x : []; }
  function texte(x, max) { return String(x == null ? "" : x).trim().slice(0, max || 200); }
  function entier(x, min, max) { var n = Math.round(Number(x)); if (!isFinite(n)) n = min; return Math.max(min, Math.min(max, n)); }

  /* Lundi de la semaine d'une date. */
  function lundi(k) { var d = date(k), j = (d.getDay() + 6) % 7; d.setDate(d.getDate() - j); return cle(d); }
  /* Date de la réunion (jour 0 = dimanche … 6 = samedi) dans la semaine de k. */
  function dansLaSemaine(k, jour) { return ajouterJours(lundi(k), (jour + 6) % 7); }

  /* ---- Prière ---- */
  function priere(o) {
    o = o && typeof o === "object" ? o : {};
    return { sujets: liste(o.sujets), personnes: liste(o.personnes), journal: o.journal && typeof o.journal === "object" ? o.journal : {} };
  }
  /* Nombre de prières notées pour chacun des n derniers jours (du plus ancien à aujourd'hui). */
  function prieresJours(P, k, n) {
    var r = [];
    for (var i = n - 1; i >= 0; i--) { var d = ajouterJours(k, -i); r.push({ date: d, n: entier(P.journal[d] || 0, 0, 999) }); }
    return r;
  }
  /* Valeurs des n derniers mois (clé AAAA-MM) : f(cléMois) → nombre. */
  function derniersMois(k, n, f) {
    var a = +k.slice(0, 4), m = +k.slice(5, 7), r = [];
    for (var i = n - 1; i >= 0; i--) { var d = new Date(a, m - 1 - i, 1), c = d.getFullYear() + "-" + pad(d.getMonth() + 1); r.push({ mois: d.getMonth(), cle: c, n: f(c) }); }
    return r;
  }
  function statsPriere(P, k) {
    var en = P.sujets.filter(function (s) { return !s.exauce; }), ex = P.sujets.filter(function (s) { return s.exauce; });
    var an = k.slice(0, 4);
    return { enCours: en.length, exauces: ex.length, exaucesAn: ex.filter(function (s) { return String(s.exauce).slice(0, 4) === an; }).length, personnes: P.personnes.length };
  }

  /* ---- Évangélisation ---- */
  var ETAPES = ["Rencontrée", "Revisitée", "Venue au culte", "Convertie"];
  function evangelisation(o) {
    o = o && typeof o === "object" ? o : {};
    return { objectif: o.objectif ? entier(o.objectif, 1, 999) : 10, ames: liste(o.ames) };
  }
  /* Âmes à relancer d'ici n jours (en retard comprises), triées par date. */
  function aRelancer(E, k, n) {
    var lim = ajouterJours(k, n);
    return E.ames.filter(function (a) { return valide(a.relance) && a.relance <= lim && (a.etape || 0) < 3; })
      .sort(function (a, b) { return a.relance < b.relance ? -1 : a.relance > b.relance ? 1 : 0; });
  }
  function statsEvang(E, k) {
    var mois = k.slice(0, 7);
    return {
      duMois: E.ames.filter(function (a) { return String(a.rencontre).slice(0, 7) === mois; }).length,
      converties: E.ames.filter(function (a) { return (a.etape || 0) >= 3; }).length,
      parEtape: [0, 1, 2, 3].map(function (e) { return E.ames.filter(function (a) { return (a.etape || 0) === e; }).length; })
    };
  }

  /* ---- Jeûne ---- */
  function jeune(o) {
    o = o && typeof o === "object" ? o : {};
    return { enCours: o.enCours && o.enCours.debut && o.enCours.fin ? o.enCours : null, historique: liste(o.historique), programme: o.programme && o.programme.debut ? o.programme : null };
  }
  /* Un jeûne dont l'heure de fin est passée rejoint l'historique. Renvoie true si quelque chose a changé. */
  function clore(J, maintenant) {
    if (J.enCours && new Date(J.enCours.fin).getTime() <= maintenant) {
      J.historique.push({ debut: J.enCours.debut, fin: J.enCours.fin, type: J.enCours.type || "" });
      J.enCours = null;
      return true;
    }
    return false;
  }
  function statsJeune(J, k) {
    var mois = k.slice(0, 7), du = J.historique.filter(function (x) { return cle(new Date(x.debut)).slice(0, 7) === mois; });
    var h = du.reduce(function (s, x) { return s + Math.max(0, new Date(x.fin) - new Date(x.debut)) / 36e5; }, 0);
    return { duMois: du.length, heuresMois: Math.round(h), total: J.historique.length };
  }
  function avancementProgramme(p, k) {
    if (!p) return null;
    var n = entier(p.jours, 1, 120), faits = liste(p.faits).filter(function (i) { return i >= 0 && i < n; });
    return { jours: n, faits: faits.length, jourActuel: Math.min(n, Math.max(0, ecart(p.debut, k) + 1)) };
  }

  /* ---- Assemblée ---- */
  function assemblee(o) {
    o = o && typeof o === "object" ? o : {};
    return { reunions: liste(o.reunions), annonces: liste(o.annonces), presences: o.presences && typeof o.presences === "object" ? o.presences : {} };
  }
  function trierReunions(l) {
    return l.slice().sort(function (a, b) { var x = ((a.jour + 6) % 7) - ((b.jour + 6) % 7); return x || String(a.heure || "").localeCompare(String(b.heure || "")); });
  }
  /* Prochaine réunion à partir de maintenant (date, heure HH:MM). */
  function prochaineReunion(A, k, heure) {
    var mieux = null;
    A.reunions.forEach(function (r) {
      for (var i = 0; i < 8; i++) {
        var d = ajouterJours(k, i);
        if (date(d).getDay() !== r.jour) continue;
        if (i === 0 && r.heure && r.heure < heure) continue;
        var cleTri = d + " " + (r.heure || "00:00");
        if (!mieux || cleTri < mieux.tri) mieux = { tri: cleTri, date: d, dans: i, reunion: r };
        break;
      }
    });
    return mieux;
  }
  /* Présence du mois : pour chaque réunion, les dates passées du mois et celles où l'on était là. */
  function presenceMois(A, k) {
    var a = +k.slice(0, 4), m = +k.slice(5, 7), n = new Date(a, m, 0).getDate(), res = [], prevu = 0, venu = 0;
    trierReunions(A.reunions).forEach(function (r) {
      var p = 0, v = 0;
      for (var j = 1; j <= n; j++) {
        var d = a + "-" + pad(m) + "-" + pad(j);
        if (d > k) break;
        if (date(d).getDay() !== r.jour) continue;
        p++;
        if (liste(A.presences[d]).indexOf(r.id) >= 0) v++;
      }
      prevu += p; venu += v;
      res.push({ reunion: r, prevu: p, venu: v });
    });
    return { lignes: res, prevu: prevu, venu: venu, taux: prevu ? venu / prevu : null };
  }

  /* ---- Formation ---- */
  function formation(o) {
    o = o && typeof o === "object" ? o : {};
    return { livres: liste(o.livres), enseignements: liste(o.enseignements), notes: liste(o.notes) };
  }
  function statsFormation(F) {
    return {
      enCours: F.livres.filter(function (l) { return !l.fini; }).length,
      lus: F.livres.filter(function (l) { return l.fini; }).length,
      ecoutes: F.enseignements.filter(function (e) { return e.fait; }).length,
      aEcouter: F.enseignements.filter(function (e) { return !e.fait; }).length,
      notes: F.notes.length
    };
  }
  function lienSur(u) { u = texte(u, 500); return /^https?:\/\/[^\s]+$/i.test(u) ? u : ""; }

  var logique = {
    cle: cle, ecart: ecart, prieresJours: prieresJours, derniersMois: derniersMois, ajouterJours: ajouterJours, lundi: lundi, dansLaSemaine: dansLaSemaine,
    priere: priere, statsPriere: statsPriere,
    ETAPES: ETAPES, evangelisation: evangelisation, aRelancer: aRelancer, statsEvang: statsEvang,
    jeune: jeune, clore: clore, statsJeune: statsJeune, avancementProgramme: avancementProgramme,
    assemblee: assemblee, trierReunions: trierReunions, prochaineReunion: prochaineReunion, presenceMois: presenceMois,
    formation: formation, statsFormation: statsFormation, lienSur: lienSur
  };

  /* ================= Écrans ================= */
  var ESPACES = {
    priere: { titre: "Carnet de prière", sous: "Sujets · exaucements · intercession", icone: "heart" },
    evangelisation: { titre: "Évangélisation", sous: "Âmes rencontrées · relances", icone: "megaphone" },
    jeune: { titre: "Jeûne et consécration", sous: "Jeûne en cours · programmes", icone: "flame" },
    assemblee: { titre: "Vie de l'assemblée", sous: "Réunions · présence · annonces", icone: "users" },
    formation: { titre: "Lecture et formation", sous: "Livres · enseignements · notes", icone: "book" }
  };

  function creer(o) {
    var $ = o.$, MOIS_C = o.MOIS_C, JOURS_L = o.JOURS_L, JOURS_C = o.JOURS || JOURS_L.map(function (j) { return j.slice(0, 3); });
    var minuterie = null, actuel = "";

    function auj() { return cle(new Date()); }
    function heureMaintenant() { var d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
    function jolieDate(k) { var d = date(k); return d.getDate() + " " + MOIS_C[d.getMonth()]; }
    function charger(nom) { return logique[nom](o.lire("espace/" + nom)); }
    function sauver(nom, v) {
      try { o.ecrire("espace/" + nom, v); }
      catch (e) { alert("L'enregistrement a échoué : la mémoire de l'appareil est pleine."); }
      afficher(nom);
    }

    /* Petit constructeur d'éléments : h("div", {class: "x", onclick: f}, enfant, "texte", …). */
    function h(tag, a) {
      var e = document.createElement(tag);
      Object.keys(a || {}).forEach(function (k) {
        var v = a[k];
        if (v === null || v === undefined || v === false) return;
        if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
        else if (k === "html") e.innerHTML = v;
        else if (k === "value") e.value = v;
        else e.setAttribute(k, v === true ? "" : v);
      });
      for (var i = 2; i < arguments.length; i++) ajouter(e, arguments[i]);
      return e;
    }
    function ajouter(e, x) {
      if (x === null || x === undefined || x === false) return;
      if (Array.isArray(x)) { x.forEach(function (y) { ajouter(e, y); }); return; }
      e.appendChild(typeof x === "object" ? x : document.createTextNode(String(x)));
    }
    function ic(n) { return o.icone(n); }
    /* Texte saisi par la personne : jamais traduit. */
    function libre(tag, cls, t) { return h(tag, { "class": (cls ? cls + " " : "") + "sans-trad", translate: "no" }, t); }
    function carte(titre, icone, contenu, cls) {
      return h("section", { "class": "ep-carte" + (cls ? " " + cls : "") },
        titre ? h("h2", { "class": "ep-titre" }, h("span", { "class": "ep-pic" }, ic(icone)), titre) : null, contenu);
    }
    function vide(t) { return h("p", { "class": "ep-vide" }, t); }
    function bouton(t, icone, f, cls, lib) { return h("button", { type: "button", "class": "ep-btn" + (cls ? " " + cls : ""), onclick: f, "aria-label": lib }, icone ? ic(icone) : null, t); }
    function mini(icone, f, lib, cls) { return h("button", { type: "button", "class": "ep-mini" + (cls ? " " + cls : ""), onclick: f, "aria-label": lib, title: lib }, ic(icone)); }
    function champ(lib, input) { return h("label", { "class": "ep-champ" }, h("span", {}, lib), input); }
    /* Formulaire repliable « + Ajouter… » ; f(form) renvoie false pour rester ouvert. */
    function ajout(titre, champs, f, ouvert) {
      var d = h("details", { "class": "ep-ajout", open: ouvert || false });
      var form = h("form", { novalidate: true }, champs, h("div", { "class": "ep-actions" }, h("button", { type: "submit", "class": "ep-btn plein" }, ic("check"), "Enregistrer")), h("p", { "class": "ep-msg", role: "status" }));
      form.addEventListener("submit", function (e) { e.preventDefault(); f(form); });
      d.appendChild(h("summary", {}, ic("plus"), titre));
      d.appendChild(form);
      return d;
    }
    function erreur(form, t) { form.querySelector(".ep-msg").textContent = t; }
    function hero(nom, stats, extra) {
      var E = ESPACES[nom];
      return h("header", { "class": "ep-hero" },
        h("div", { "class": "ep-hero-haut" }, h("span", { "class": "ep-hero-ic" }, ic(E.icone)), h("div", {}, h("h1", {}, E.titre), h("p", {}, E.sous))),
        extra || null,
        stats ? h("div", { "class": "ep-stats" }, stats.map(function (s) { return h("div", { "class": "ep-stat" }, h("b", {}, String(s[0])), h("span", {}, s[1])); })) : null);
    }
    function barre(p, couleur) { var i = h("i"); i.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + "%"; if (couleur) i.style.background = couleur; return h("span", { "class": "ep-barre" }, i); }
    /* Demande avant d'effacer : la fenêtre de confirmation de l'application. */
    function demande(t, lib, f) { o.confirmer(t, "", lib).then(function (ok) { if (ok) f(); }); }
    /* Petit diagramme en barres : [{lib, n, info}] */
    var TEINTES = ["#F2547A", "#F5B94A", "#22C1DC", "#7C6CF0", "#2FB866", "#5A4FCF", "#E86FA4"];
    function barres(titre, icone, donnees, total, cls) {
      var max = Math.max(1, Math.max.apply(null, donnees.map(function (x) { return x.n; })));
      return carte(titre, icone, [
        total ? h("p", { "class": "ep-barres-total" }, total) : null,
        h("div", { "class": "ep-barres" }, donnees.map(function (x, i) {
          var b = h("i"); b.style.height = Math.max(4, Math.round(x.n / max * 100)) + "%"; b.style.background = x.c || TEINTES[i % TEINTES.length];
          return h("div", { "class": "ep-barre-col" + (x.actif ? " actif" : "") }, h("b", {}, String(x.n)), h("span", { "class": "ep-barre-fut" }, b), h("small", {}, x.lib));
        }))], cls);
    }
    /* La Parole de l'espace et quelques conseils. */
    var PAROLES = {
      priere: ["« Ne vous inquiétez de rien ; mais en toute chose faites connaître vos besoins à Dieu par des prières et des supplications, avec des actions de grâces. »", "Philippiens 4.6"],
      evangelisation: ["« Allez par tout le monde, et prêchez la bonne nouvelle à toute la création. »", "Marc 16.15"],
      jeune: ["« Mais quand tu jeûnes, parfume ta tête et lave ton visage, afin de ne pas montrer aux hommes que tu jeûnes, mais à ton Père qui est là dans le lieu secret. »", "Matthieu 6.17-18"],
      assemblee: ["« N'abandonnons pas notre assemblée, comme c'est la coutume de quelques-uns ; mais exhortons-nous réciproquement. »", "Hébreux 10.25"],
      formation: ["« Ta parole est une lampe à mes pieds, et une lumière sur mon sentier. »", "Psaume 119.105"]
    };
    var CONSEILS = {
      priere: ["Touchez « J'ai prié » chaque fois que vous priez pour un sujet : vos sept derniers jours s'affichent ici.", "Notez un verset pour chaque sujet et proclamez-le dans la prière.", "Quand Dieu répond, touchez « Exaucé » : le sujet rejoint vos exaucements."],
      evangelisation: ["Notez chaque personne le jour même, avec son numéro et le lieu de la rencontre.", "Fixez une date de relance : elle apparaît dans « À relancer cette semaine ».", "Faites avancer le chemin de chaque âme jusqu'à la conversion."],
      jeune: ["Choisissez la durée avant de commencer : le minuteur s'arrête tout seul à l'heure prévue.", "Pour une consécration de plusieurs jours, cochez chaque jour accompli.", "Vos heures de jeûne des derniers mois s'affichent ici."],
      assemblee: ["Ajoutez toutes les réunions de la semaine : culte, prière, étude biblique.", "Après chaque réunion, touchez « J'y étais ».", "Notez les annonces pour ne rien oublier."],
      formation: ["Indiquez la page atteinte après chaque lecture.", "Ajoutez le lien d'un enseignement pour l'ouvrir d'un geste.", "Gardez une note pour chaque passage étudié."]
    };
    function parole(nom) {
      var P = PAROLES[nom];
      return h("section", { "class": "ep-parole" }, h("span", { "class": "ep-parole-ic" }, ic("book-open")),
        h("p", {}, P[0]), h("b", {}, P[1]));
    }
    function conseils(nom) {
      return carte("Bon à savoir", "bell", h("ol", { "class": "ep-conseils" }, CONSEILS[nom].map(function (t, i) {
        return h("li", {}, h("span", { style: "background:" + TEINTES[i % TEINTES.length] }, String(i + 1)), h("p", {}, t));
      })), "ep-carte-conseils");
    }
    function tel(t) { var n = String(t || "").replace(/[^\d+]/g, ""); return n.length >= 6 ? n : ""; }

    /* ---------- Carnet de prière ---------- */
    var COULEURS = ["#F2547A", "#7C6CF0", "#22C1DC", "#F5B94A", "#2FB866", "#E86FA4"];
    function vuePriere() {
      var P = charger("priere"), k = auj(), S = statsPriere(P, k);
      var enCours = P.sujets.filter(function (s) { return !s.exauce; }), exauces = P.sujets.filter(function (s) { return s.exauce; })
        .sort(function (a, b) { return a.exauce < b.exauce ? 1 : -1; });
      function maj(f) { f(); sauver("priere", P); }
      var corps = [hero("priere", [[S.enCours, "Sujets en cours"], [S.exaucesAn, "Exaucés cette année"], [S.personnes, "Personnes portées"]])];

      corps.push(ajout("Nouveau sujet de prière", [
        champ("Sujet", h("input", { name: "titre", maxlength: "120", autocomplete: "off", placeholder: "Ex. : la santé de maman" })),
        champ("Verset (facultatif)", h("input", { name: "verset", maxlength: "200", autocomplete: "off", placeholder: "Ex. : Philippiens 4.6" }))
      ], function (f) {
        var t = texte(f.titre.value, 120);
        if (!t) { erreur(f, "Écrivez le sujet de prière."); return; }
        maj(function () { P.sujets.unshift({ id: id(), titre: t, verset: texte(f.verset.value, 200), debut: k, fois: 0, derniere: "" }); });
      }, !P.sujets.length));

      corps.push(carte("Sujets en cours", "heart", enCours.length ? enCours.map(function (s, i) {
        var j = ecart(s.debut, k), deja = s.derniere === k;
        return h("article", { "class": "ep-ligne" }, h("span", { "class": "ep-trait", style: "background:" + COULEURS[i % COULEURS.length] }),
          h("div", { "class": "ep-ligne-txt" }, libre("b", "", s.titre),
            h("small", {}, j <= 0 ? "Depuis aujourd'hui" : j === 1 ? "Depuis 1 jour" : "Depuis " + j + " jours", " · ", s.fois === 1 ? "prié 1 fois" : "prié " + (s.fois || 0) + " fois"),
            s.verset ? libre("em", "", s.verset) : null),
          h("div", { "class": "ep-ligne-act" },
            bouton(deja ? "Prié aujourd'hui" : "J'ai prié", deja ? "check" : "heart", function () { maj(function () { s.fois = (s.fois || 0) + 1; s.derniere = k; P.journal[k] = (P.journal[k] || 0) + 1;
              Object.keys(P.journal).forEach(function (d) { if (ecart(d, k) > 90) delete P.journal[d]; }); }); }, deja ? "doux" : "plein"),
            bouton("Exaucé", "check", function () { demande("Marquer ce sujet comme exaucé ?", "Exaucé", function () { maj(function () { s.exauce = k; }); }); }, "vert"),
            mini("trash", function () { demande("Supprimer ce sujet de prière ?", "Supprimer", function () { maj(function () { P.sujets.splice(P.sujets.indexOf(s), 1); }); }); }, "Supprimer", "rouge")));
      }) : vide("Aucun sujet en cours. Ajoutez-en un ci-dessus.")));

      corps.push(carte("Exaucements", "check", exauces.length ? exauces.map(function (s) {
        var j = ecart(s.debut, s.exauce);
        return h("article", { "class": "ep-ligne exauce" }, h("span", { "class": "ep-coche" }, ic("check")),
          h("div", { "class": "ep-ligne-txt" }, libre("b", "", s.titre), h("small", {}, "Exaucé le " + jolieDate(s.exauce), " · ", j <= 0 ? "le jour même" : j === 1 ? "après 1 jour" : "après " + j + " jours"), s.verset ? libre("em", "", s.verset) : null),
          h("div", { "class": "ep-ligne-act" },
            mini("left", function () { maj(function () { delete s.exauce; }); }, "Remettre en cours"),
            mini("trash", function () { demande("Supprimer ce sujet de prière ?", "Supprimer", function () { maj(function () { P.sujets.splice(P.sujets.indexOf(s), 1); }); }); }, "Supprimer", "rouge")));
      }) : vide("Les sujets exaucés s'afficheront ici. Rendez grâce !"), "vert"));

      corps.push(carte("Personnes que je porte dans l'intercession", "users", [
        P.personnes.length ? h("div", { "class": "ep-puces" }, P.personnes.map(function (p) {
          return h("span", { "class": "ep-puce" }, h("span", {}, libre("b", "", p.nom), p.motif ? libre("small", "", p.motif) : null),
            mini("x", function () { demande("Retirer cette personne de la liste ?", "Retirer", function () { maj(function () { P.personnes.splice(P.personnes.indexOf(p), 1); }); }); }, "Retirer"));
        })) : vide("Personne pour l'instant."),
        ajout("Ajouter une personne", [
          champ("Nom", h("input", { name: "nom", maxlength: "80", autocomplete: "off" })),
          champ("Pour quoi prier (facultatif)", h("input", { name: "motif", maxlength: "120", autocomplete: "off" }))
        ], function (f) {
          var n = texte(f.nom.value, 80);
          if (!n) { erreur(f, "Écrivez le nom de la personne."); return; }
          maj(function () { P.personnes.push({ id: id(), nom: n, motif: texte(f.motif.value, 120) }); });
        })
      ]));
      var J7 = prieresJours(P, k, 7).map(function (x) { return { lib: JOURS_C[date(x.date).getDay()], n: x.n, actif: x.date === k }; });
      var t7 = J7.reduce(function (a, x) { return a + x.n; }, 0);
      corps.push(barres("Mes 7 derniers jours", "chart", J7, t7 === 1 ? "1 prière notée" : t7 + " prières notées"));
      corps.push(parole("priere"), conseils("priere"));
      return corps;
    }

    /* ---------- Évangélisation ---------- */
    var COUL_ETAPES = ["#F5B94A", "#22C1DC", "#7C6CF0", "#2FB866"];
    function anneau(p, centre, sous, couleur) {
      var R = 50, C = 2 * Math.PI * R, L = C * Math.max(0, Math.min(1, p));
      return h("div", { "class": "ep-anneau", html: '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="' + R + '" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="12"/>' +
        '<circle cx="60" cy="60" r="' + R + '" fill="none" stroke="' + (couleur || "#fff") + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + L.toFixed(1) + " " + C.toFixed(1) + '" transform="rotate(-90 60 60)"/></svg>' },
        h("span", {}, h("b", {}, centre), h("small", {}, sous)));
    }
    function vueEvangelisation() {
      var E = charger("evangelisation"), k = auj(), S = statsEvang(E, k), rel = aRelancer(E, k, 7);
      function maj(f) { f(); sauver("evangelisation", E); }
      var corps = [hero("evangelisation", [[rel.length, "À relancer cette semaine"], [S.converties, "Âmes converties"], [E.ames.length, "Âmes suivies"]],
        h("div", { "class": "ep-hero-anneau" }, anneau(S.duMois / E.objectif, S.duMois + " / " + E.objectif, "ce mois-ci", "#FFE3A3"),
          h("div", {}, h("b", {}, "Âmes rencontrées"),
            h("label", { "class": "ep-objectif" }, h("span", {}, "Objectif du mois"), h("input", { type: "number", min: "1", max: "999", inputmode: "numeric", value: String(E.objectif),
              onchange: function () { var v = entier(this.value, 1, 999); maj(function () { E.objectif = v; }); } })))))];

      corps.push(ajout("Nouvelle âme rencontrée", [
        champ("Nom", h("input", { name: "nom", maxlength: "80", autocomplete: "off" })),
        champ("Téléphone (facultatif)", h("input", { name: "tel", maxlength: "30", inputmode: "tel", autocomplete: "off" })),
        champ("Lieu (facultatif)", h("input", { name: "lieu", maxlength: "80", autocomplete: "off" })),
        h("div", { "class": "ep-deux" },
          champ("Rencontrée le", h("input", { name: "rencontre", type: "date", value: k })),
          champ("À relancer le", h("input", { name: "relance", type: "date", value: ajouterJours(k, 3) })))
      ], function (f) {
        var n = texte(f.nom.value, 80);
        if (!n) { erreur(f, "Écrivez le nom de la personne."); return; }
        maj(function () { E.ames.unshift({ id: id(), nom: n, tel: texte(f.tel.value, 30), lieu: texte(f.lieu.value, 80), rencontre: valide(f.rencontre.value) ? f.rencontre.value : k, relance: valide(f.relance.value) ? f.relance.value : "", etape: 0, visites: 0 }); });
      }, !E.ames.length));

      corps.push(carte("À relancer cette semaine", "bell", rel.length ? rel.map(function (a) {
        var d = ecart(k, a.relance), quand = d < 0 ? ["En retard", " · ", jolieDate(a.relance)] : d === 0 ? "Aujourd'hui" : d === 1 ? "Demain" : [JOURS_L[date(a.relance).getDay()], " ", jolieDate(a.relance)];
        return h("article", { "class": "ep-ligne" }, h("span", { "class": "ep-trait", style: "background:" + (d < 0 ? "#E5484D" : d === 0 ? "#F5B94A" : "#22C1DC") }),
          h("div", { "class": "ep-ligne-txt" }, libre("b", "", a.nom), h("small", { "class": d < 0 ? "rouge" : "" }, quand)),
          h("div", { "class": "ep-ligne-act" },
            tel(a.tel) ? h("a", { "class": "ep-mini", href: "tel:" + tel(a.tel), "aria-label": "Appeler", title: "Appeler" }, ic("phone")) : null,
            bouton("Relancée", "check", function () { maj(function () { a.visites = (a.visites || 0) + 1; if ((a.etape || 0) < 1) a.etape = 1; a.relance = ajouterJours(k, 7); }); }, "plein")));
      }) : vide("Personne à relancer dans les 7 prochains jours.")));

      corps.push(carte("Le chemin des âmes", "users", [
        h("div", { "class": "ep-etapes-resume" }, ETAPES.map(function (t, i) { return h("span", { style: "--c:" + COUL_ETAPES[i] }, h("b", {}, String(S.parEtape[i])), t); })),
        E.ames.length ? E.ames.map(function (a) {
          return h("article", { "class": "ep-ame" },
            h("div", { "class": "ep-ame-haut" }, h("div", { "class": "ep-ligne-txt" }, libre("b", "", a.nom),
              h("small", {}, "Rencontrée le " + jolieDate(a.rencontre), a.lieu ? [" · ", libre("span", "", a.lieu)] : null)),
              tel(a.tel) ? h("a", { "class": "ep-mini", href: "tel:" + tel(a.tel), "aria-label": "Appeler", title: "Appeler" }, ic("phone")) : null,
              mini("trash", function () { demande("Supprimer cette personne de la liste ?", "Supprimer", function () { maj(function () { E.ames.splice(E.ames.indexOf(a), 1); }); }); }, "Supprimer", "rouge")),
            h("div", { "class": "ep-etapes", role: "group", "aria-label": "Étape" }, ETAPES.map(function (t, i) {
              return h("button", { type: "button", "class": "ep-etape" + (i <= (a.etape || 0) ? " fait" : ""), style: "--c:" + COUL_ETAPES[i], "aria-pressed": i === (a.etape || 0) ? "true" : "false",
                onclick: function () { maj(function () { a.etape = i; if (i >= 3) a.relance = ""; }); } }, t);
            })),
            (a.etape || 0) < 3 ? h("label", { "class": "ep-relance" }, h("span", {}, "Prochaine relance"), h("input", { type: "date", value: a.relance || "",
              onchange: function () { var v = this.value; maj(function () { a.relance = valide(v) ? v : ""; }); } })) : null);
        }) : vide("Notez ici les personnes rencontrées pour suivre leur chemin.")
      ]));
      var M6 = derniersMois(k, 6, function (c) { return E.ames.filter(function (a) { return String(a.rencontre).slice(0, 7) === c; }).length; })
        .map(function (x) { return { lib: MOIS_C[x.mois], n: x.n, actif: x.cle === k.slice(0, 7) }; });
      corps.push(barres("Âmes rencontrées par mois", "chart", M6));
      corps.push(parole("evangelisation"), conseils("evangelisation"));
      return corps;
    }

    /* ---------- Jeûne et consécration ---------- */
    var TYPES_JEUNE = ["Jeûne sec", "Jeûne avec de l'eau", "Jeûne partiel"];
    function duree(ms) { var m = Math.max(0, Math.round(ms / 6e4)); return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
    function heureDe(iso) { var d = new Date(iso); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
    function vueJeune() {
      var J = charger("jeune"), k = auj(), now = Date.now();
      if (clore(J, now)) o.ecrire("espace/jeune", J);
      var S = statsJeune(J, k), A = avancementProgramme(J.programme, k);
      function maj(f) { f(); sauver("jeune", J); }
      var en = J.enCours, corps = [];
      var bloc;
      if (en) {
        var deb = new Date(en.debut).getTime(), fin = new Date(en.fin).getTime(), p = (now - deb) / Math.max(1, fin - deb);
        bloc = h("div", { "class": "ep-jeune-en" }, anneau(p, duree(fin - now), "restant", "#F5B94A"),
          h("div", {}, libre("b", "", en.type || "Jeûne"), h("small", {}, "Commencé à " + heureDe(en.debut), " · ", cle(new Date(en.fin)) !== k ? "Fin prévue le " + jolieDate(cle(new Date(en.fin))) + " à " + heureDe(en.fin) : "Fin prévue à " + heureDe(en.fin)),
            h("small", {}, "Déjà " + duree(now - deb) + " de jeûne"),
            bouton("Terminer maintenant", "stop", function () { demande("Terminer le jeûne maintenant ?", "Terminer", function () { maj(function () { J.historique.push({ debut: en.debut, fin: new Date().toISOString(), type: en.type || "" }); J.enCours = null; }); }); }, "clair")));
      } else {
        var choisi = { h: 12, type: TYPES_JEUNE[0] };
        var heures = h("div", { "class": "ep-choix", role: "radiogroup", "aria-label": "Durée" }, [6, 12, 18, 24, 36, 48, 72].map(function (n) {
          return h("button", { type: "button", role: "radio", "aria-checked": n === choisi.h ? "true" : "false", onclick: function () {
            choisi.h = n; Array.prototype.forEach.call(heures.children, function (b) { b.setAttribute("aria-checked", b === this ? "true" : "false"); }, this);
          } }, n + " h");
        }));
        var type = h("select", { "aria-label": "Type de jeûne" }, TYPES_JEUNE.map(function (t) { return h("option", { value: t }, t); }));
        bloc = h("div", { "class": "ep-jeune-debut" }, h("b", {}, "Commencer un jeûne maintenant"), heures, type,
          bouton("Commencer", "flame", function () { var d = new Date(); maj(function () { J.enCours = { debut: d.toISOString(), fin: new Date(d.getTime() + choisi.h * 36e5).toISOString(), type: type.value }; }); }, "or"));
      }
      corps.push(hero("jeune", [[S.duMois, "Jeûnes ce mois-ci"], [S.heuresMois + " h", "Heures de jeûne ce mois-ci"], [S.total, "Jeûnes notés"]], bloc));

      if (J.programme) {
        var pr = J.programme;
        corps.push(carte(null, null, [
          h("div", { "class": "ep-prog-tete" }, h("div", {}, libre("b", "", pr.titre || "Consécration"), h("small", {}, "Depuis le " + jolieDate(pr.debut), " · ", A.faits + " / " + A.jours + " jours accomplis")),
            mini("trash", function () { demande("Arrêter et effacer ce programme ?", "Effacer", function () { maj(function () { J.programme = null; }); }); }, "Effacer le programme", "rouge")),
          barre(A.faits / A.jours, "linear-gradient(90deg,#F5B94A,#F2547A)"),
          h("div", { "class": "ep-jours" }, Array.apply(null, Array(A.jours)).map(function (x, i) {
            var fait = liste(pr.faits).indexOf(i) >= 0, futur = i >= A.jourActuel;
            return h("button", { type: "button", "class": "ep-jour" + (fait ? " fait" : "") + (i === A.jourActuel - 1 ? " auj" : ""), disabled: futur, "aria-pressed": fait ? "true" : "false", "aria-label": "Jour " + (i + 1),
              onclick: function () { maj(function () { pr.faits = liste(pr.faits); var j = pr.faits.indexOf(i); if (j >= 0) pr.faits.splice(j, 1); else pr.faits.push(i); }); } }, String(i + 1));
          }))
        ], "ep-prog"));
      } else {
        corps.push(ajout("Commencer un programme de consécration", [
          champ("Titre", h("input", { name: "titre", maxlength: "80", autocomplete: "off", placeholder: "Ex. : 21 jours de consécration" })),
          h("div", { "class": "ep-deux" },
            champ("Nombre de jours", h("input", { name: "jours", type: "number", min: "1", max: "120", value: "21", inputmode: "numeric" })),
            champ("Premier jour", h("input", { name: "debut", type: "date", value: k })))
        ], function (f) {
          maj(function () { J.programme = { titre: texte(f.titre.value, 80) || "Consécration", jours: entier(f.jours.value, 1, 120), debut: valide(f.debut.value) ? f.debut.value : k, faits: [] }; });
        }));
      }

      var hist = J.historique.slice(-12).reverse();
      corps.push(carte("Derniers jeûnes", "clock", hist.length ? hist.map(function (x) {
        var d = cle(new Date(x.debut));
        return h("article", { "class": "ep-ligne" }, h("span", { "class": "ep-trait", style: "background:#F5B94A" }),
          h("div", { "class": "ep-ligne-txt" }, h("b", {}, jolieDate(d), " · ", duree(new Date(x.fin) - new Date(x.debut))), x.type ? libre("small", "", x.type) : null),
          mini("trash", function () { demande("Effacer ce jeûne ?", "Effacer", function () { maj(function () { J.historique.splice(J.historique.indexOf(x), 1); }); }); }, "Effacer", "rouge"));
      }) : vide("Vos jeûnes terminés s'afficheront ici.")));
      var H6 = derniersMois(k, 6, function (c) { return Math.round(J.historique.filter(function (x) { return cle(new Date(x.debut)).slice(0, 7) === c; })
        .reduce(function (a, x) { return a + Math.max(0, new Date(x.fin) - new Date(x.debut)) / 36e5; }, 0)); })
        .map(function (x) { return { lib: MOIS_C[x.mois], n: x.n, actif: x.cle === k.slice(0, 7) }; });
      corps.push(barres("Heures de jeûne par mois", "chart", H6));
      corps.push(parole("jeune"), conseils("jeune"));
      return corps;
    }

    /* ---------- Vie de l'assemblée ---------- */
    function vueAssemblee() {
      var A = charger("assemblee"), k = auj(), P = prochaineReunion(A, k, heureMaintenant()), M = presenceMois(A, k), nomA = o.nomAssemblee();
      function maj(f) { f(); sauver("assemblee", A); }
      var extra = P ? h("div", { "class": "ep-prochaine" }, h("small", {}, "Prochaine réunion"), libre("b", "", P.reunion.titre),
        h("span", {}, P.dans === 0 ? "Aujourd'hui" : P.dans === 1 ? "Demain" : [JOURS_L[P.reunion.jour], " ", jolieDate(P.date)], P.reunion.heure ? [" · ", P.reunion.heure] : null, P.reunion.lieu ? [" · ", libre("span", "", P.reunion.lieu)] : null))
        : h("div", { "class": "ep-prochaine" }, h("small", {}, "Prochaine réunion"), h("b", {}, "Ajoutez le programme de la semaine"));
      var hd = hero("assemblee", [[M.taux === null ? "–" : Math.round(M.taux * 100) + " %", "Présence ce mois-ci"], [A.reunions.length, "Réunions par semaine"], [A.annonces.length, "Annonces"]], extra);
      if (nomA) hd.querySelector(".ep-hero-haut p").replaceWith(libre("p", "", nomA));
      var corps = [hd];

      corps.push(carte("Programme de la semaine", "calendar", [
        A.reunions.length ? trierReunions(A.reunions).map(function (r) {
          var d = dansLaSemaine(k, r.jour), la = liste(A.presences[d]).indexOf(r.id) >= 0, passe = d <= k;
          return h("article", { "class": "ep-ligne" + (d === k ? " auj" : "") },
            h("span", { "class": "ep-date" }, h("b", {}, JOURS_L[r.jour].slice(0, 3)), h("small", {}, r.heure || "")),
            h("div", { "class": "ep-ligne-txt" }, libre("b", "", r.titre), h("small", {}, jolieDate(d), r.lieu ? [" · ", libre("span", "", r.lieu)] : null)),
            h("div", { "class": "ep-ligne-act" },
              h("button", { type: "button", "class": "ep-btn " + (la ? "vert" : "doux"), disabled: !passe, "aria-pressed": la ? "true" : "false",
                onclick: function () { maj(function () { var l = liste(A.presences[d]).slice(), i = l.indexOf(r.id); if (i >= 0) l.splice(i, 1); else l.push(r.id); if (l.length) A.presences[d] = l; else delete A.presences[d]; }); } },
                ic(la ? "check" : "user-check"), la ? "J'y étais" : "Présent ?"),
              mini("trash", function () { demande("Retirer cette réunion du programme ?", "Retirer", function () { maj(function () { A.reunions.splice(A.reunions.indexOf(r), 1); }); }); }, "Retirer", "rouge")));
        }) : vide("Ajoutez les réunions de votre assemblée (culte, prière, étude…)."),
        ajout("Ajouter une réunion", [
          champ("Réunion", h("input", { name: "titre", maxlength: "80", autocomplete: "off", placeholder: "Ex. : Culte du dimanche" })),
          h("div", { "class": "ep-deux" },
            champ("Jour", h("select", { name: "jour" }, [1, 2, 3, 4, 5, 6, 0].map(function (j) { return h("option", { value: String(j) }, JOURS_L[j]); }))),
            champ("Heure", h("input", { name: "heure", type: "time", value: "18:00" }))),
          champ("Lieu (facultatif)", h("input", { name: "lieu", maxlength: "80", autocomplete: "off" }))
        ], function (f) {
          var t = texte(f.titre.value, 80);
          if (!t) { erreur(f, "Écrivez le nom de la réunion."); return; }
          maj(function () { A.reunions.push({ id: id(), titre: t, jour: entier(f.jour.value, 0, 6), heure: /^\d{2}:\d{2}$/.test(f.heure.value) ? f.heure.value : "", lieu: texte(f.lieu.value, 80) }); });
        }, !A.reunions.length)
      ]));

      if (A.reunions.length) corps.push(carte("Ma présence ce mois-ci", "chart", M.lignes.map(function (l, i) {
        return h("div", { "class": "ep-presence" }, h("div", {}, libre("b", "", l.reunion.titre), h("span", {}, l.venu + " / " + l.prevu)),
          barre(l.prevu ? l.venu / l.prevu : 0, COULEURS[(i + 2) % COULEURS.length]));
      })));

      var ann = A.annonces.slice().sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); });
      corps.push(carte("Annonces", "megaphone", [
        ann.length ? ann.map(function (a) {
          return h("article", { "class": "ep-ligne" }, h("span", { "class": "ep-trait", style: "background:#22C1DC" }),
            h("div", { "class": "ep-ligne-txt" }, libre("b", "", a.texte), a.date ? h("small", {}, jolieDate(a.date)) : null),
            mini("trash", function () { demande("Effacer cette annonce ?", "Effacer", function () { maj(function () { A.annonces.splice(A.annonces.indexOf(a), 1); }); }); }, "Effacer", "rouge"));
        }) : vide("Aucune annonce notée."),
        ajout("Noter une annonce", [
          champ("Annonce", h("input", { name: "texte", maxlength: "200", autocomplete: "off" })),
          champ("Date (facultatif)", h("input", { name: "date", type: "date" }))
        ], function (f) {
          var t = texte(f.texte.value, 200);
          if (!t) { erreur(f, "Écrivez l'annonce."); return; }
          maj(function () { A.annonces.push({ id: id(), texte: t, date: valide(f.date.value) ? f.date.value : "" }); });
        })
      ]));
      var S4 = [];
      for (var w = 3; w >= 0; w--) {
        var l0 = ajouterJours(lundi(k), -7 * w), venu = 0;
        for (var dd = 0; dd < 7; dd++) { var dj = ajouterJours(l0, dd); if (dj <= k) venu += liste(A.presences[dj]).length; }
        S4.push({ lib: jolieDate(l0), n: venu, actif: w === 0 });
      }
      corps.push(barres("Réunions suivies par semaine", "chart", S4));
      corps.push(parole("assemblee"), conseils("assemblee"));
      return corps;
    }

    /* ---------- Lecture et formation ---------- */
    var TYPES_ENS = ["Audio", "Vidéo", "Écrit"];
    function vueFormation() {
      var F = charger("formation"), k = auj(), S = statsFormation(F);
      function maj(f) { f(); sauver("formation", F); }
      var cours = F.livres.filter(function (l) { return !l.fini; }), lus = F.livres.filter(function (l) { return l.fini; });
      var l0 = cours[0];
      var extra = l0 ? h("div", { "class": "ep-livre-hero" }, h("small", {}, "Livre en cours"), libre("b", "", l0.titre),
        barre(l0.pages ? (l0.lues || 0) / l0.pages : 0, "#FFE3A3"), h("span", {}, "Page " + (l0.lues || 0) + (l0.pages ? " sur " + l0.pages : ""), l0.pages ? [" · ", Math.round((l0.lues || 0) / l0.pages * 100) + " %"] : null)) : null;
      var corps = [hero("formation", [[S.lus, "Livres lus"], [S.ecoutes, "Enseignements suivis"], [S.notes, "Notes d'étude"]], extra)];

      corps.push(carte("Mes livres", "book", [
        cours.length ? cours.map(function (l) {
          var p = l.pages ? (l.lues || 0) / l.pages : 0;
          return h("article", { "class": "ep-livre" },
            h("div", { "class": "ep-ligne-txt" }, libre("b", "", l.titre), l.auteur ? libre("small", "", l.auteur) : null),
            barre(p, "linear-gradient(90deg,#7C6CF0,#E86FA4)"),
            h("div", { "class": "ep-livre-pied" },
              h("label", { "class": "ep-page" }, h("span", {}, "Page atteinte"), h("input", { type: "number", min: "0", max: l.pages ? String(l.pages) : null, inputmode: "numeric", value: String(l.lues || 0),
                onchange: function () { var v = entier(this.value, 0, l.pages || 99999); maj(function () { l.lues = v; if (l.pages && v >= l.pages) { l.fini = k; } }); } })),
              h("span", { "class": "ep-sur" }, l.pages ? "sur " + l.pages : ""),
              bouton("Terminé", "check", function () { maj(function () { l.fini = k; if (l.pages) l.lues = l.pages; }); }, "vert"),
              mini("trash", function () { demande("Retirer ce livre ?", "Retirer", function () { maj(function () { F.livres.splice(F.livres.indexOf(l), 1); }); }); }, "Retirer", "rouge")));
        }) : vide("Aucun livre en cours."),
        ajout("Ajouter un livre", [
          champ("Titre", h("input", { name: "titre", maxlength: "120", autocomplete: "off" })),
          h("div", { "class": "ep-deux" },
            champ("Auteur (facultatif)", h("input", { name: "auteur", maxlength: "80", autocomplete: "off" })),
            champ("Nombre de pages", h("input", { name: "pages", type: "number", min: "0", max: "99999", inputmode: "numeric" })))
        ], function (f) {
          var t = texte(f.titre.value, 120);
          if (!t) { erreur(f, "Écrivez le titre du livre."); return; }
          maj(function () { F.livres.push({ id: id(), titre: t, auteur: texte(f.auteur.value, 80), pages: entier(f.pages.value || 0, 0, 99999), lues: 0, debut: k }); });
        }, !F.livres.length),
        lus.length ? h("details", { "class": "ep-lus" }, h("summary", {}, lus.length === 1 ? "1 livre lu" : lus.length + " livres lus"),
          lus.map(function (l) {
            return h("div", { "class": "ep-lu" }, ic("check"), libre("span", "", l.titre), h("small", {}, jolieDate(l.fini)),
              mini("left", function () { maj(function () { delete l.fini; }); }, "Reprendre la lecture"));
          })) : null
      ]));

      corps.push(carte("Enseignements à écouter", "megaphone", [
        F.enseignements.length ? F.enseignements.map(function (e) {
          var u = lienSur(e.lien);
          return h("article", { "class": "ep-ligne" + (e.fait ? " fait" : "") },
            h("button", { type: "button", "class": "ep-case" + (e.fait ? " oui" : ""), "aria-pressed": e.fait ? "true" : "false", "aria-label": "Suivi",
              onclick: function () { maj(function () { if (e.fait) delete e.fait; else e.fait = k; }); } }, ic("check")),
            h("div", { "class": "ep-ligne-txt" }, libre("b", "", e.titre), h("small", {}, e.type || "", e.orateur ? [" · ", libre("span", "", e.orateur)] : null)),
            h("div", { "class": "ep-ligne-act" },
              u ? h("a", { "class": "ep-mini", href: u, target: "_blank", rel: "noopener noreferrer", "aria-label": "Ouvrir le lien", title: "Ouvrir le lien" }, ic("right")) : null,
              mini("trash", function () { demande("Retirer cet enseignement ?", "Retirer", function () { maj(function () { F.enseignements.splice(F.enseignements.indexOf(e), 1); }); }); }, "Retirer", "rouge")));
        }) : vide("Notez les enseignements à écouter ou à lire."),
        ajout("Ajouter un enseignement", [
          champ("Titre", h("input", { name: "titre", maxlength: "120", autocomplete: "off" })),
          h("div", { "class": "ep-deux" },
            champ("Orateur (facultatif)", h("input", { name: "orateur", maxlength: "80", autocomplete: "off" })),
            champ("Genre", h("select", { name: "type" }, TYPES_ENS.map(function (t) { return h("option", { value: t }, t); })))),
          champ("Lien (facultatif)", h("input", { name: "lien", type: "url", maxlength: "500", autocomplete: "off", placeholder: "https://…" }))
        ], function (f) {
          var t = texte(f.titre.value, 120);
          if (!t) { erreur(f, "Écrivez le titre de l'enseignement."); return; }
          if (texte(f.lien.value) && !lienSur(f.lien.value)) { erreur(f, "Le lien doit commencer par https://"); return; }
          maj(function () { F.enseignements.push({ id: id(), titre: t, orateur: texte(f.orateur.value, 80), type: TYPES_ENS.indexOf(f.type.value) >= 0 ? f.type.value : "", lien: lienSur(f.lien.value) }); });
        })
      ]));

      var notes = F.notes.slice().sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); });
      corps.push(carte("Notes d'étude biblique", "pencil", [
        ajout("Nouvelle note", [
          champ("Passage", h("input", { name: "ref", maxlength: "80", autocomplete: "off", placeholder: "Ex. : Jean 15.1-8" })),
          champ("Ce que j'ai appris", h("textarea", { name: "texte", rows: "4", maxlength: "4000" }))
        ], function (f) {
          var t = texte(f.texte.value, 4000);
          if (!t) { erreur(f, "Écrivez votre note."); return; }
          maj(function () { F.notes.push({ id: id(), date: k, ref: texte(f.ref.value, 80), texte: t }); });
        }),
        notes.length ? notes.map(function (n) {
          return h("article", { "class": "ep-note" }, h("div", { "class": "ep-note-tete" }, n.ref ? libre("b", "", n.ref) : h("b", {}, "Note"), h("small", {}, jolieDate(n.date)),
            mini("trash", function () { demande("Effacer cette note ?", "Effacer", function () { maj(function () { F.notes.splice(F.notes.indexOf(n), 1); }); }); }, "Effacer", "rouge")),
            libre("p", "", n.texte));
        }) : vide("Vos notes d'étude s'afficheront ici.")
      ]));
      corps.push(barres("Mon parcours", "chart", [
        { lib: "Livres lus", n: S.lus }, { lib: "En cours", n: S.enCours }, { lib: "Enseignements suivis", n: S.ecoutes },
        { lib: "À écouter", n: S.aEcouter }, { lib: "Notes d'étude", n: S.notes }]));
      corps.push(parole("formation"), conseils("formation"));
      return corps;
    }

    var VUES = { priere: vuePriere, evangelisation: vueEvangelisation, jeune: vueJeune, assemblee: vueAssemblee, formation: vueFormation };
    function afficher(nom) {
      var boite = $("ep-" + nom);
      if (!boite || !VUES[nom]) return;
      actuel = nom;
      o.titres(ESPACES[nom].titre, ESPACES[nom].sous);
      var y = window.scrollY;
      boite.textContent = "";
      /* L'en-tête sur toute la largeur, puis les cartes en colonnes (une sur téléphone, deux ou trois sur grand écran). */
      var parties = VUES[nom]();
      ajouter(boite, parties[0]);
      ajouter(boite, h("div", { "class": "ep-corps" }, parties.slice(1)));
      if (boite.__deja) window.scrollTo(0, y);
      boite.__deja = true;
      clearInterval(minuterie);
      if (nom === "jeune") minuterie = setInterval(function () { if (o.vueActuelle() === "jeune" && !document.querySelector("#ep-jeune :focus")) afficher("jeune"); else if (o.vueActuelle() !== "jeune") clearInterval(minuterie); }, 30000);
    }
    /* Chiffres pour les cartes de l'accueil. */
    function resume() {
      var k = auj(), P = statsPriere(charger("priere"), k), E = charger("evangelisation"), J = charger("jeune"), A = charger("assemblee"), F = charger("formation");
      var pr = prochaineReunion(A, k, heureMaintenant()), l0 = F.livres.filter(function (l) { return !l.fini; })[0];
      return {
        priere: P.enCours ? (P.enCours === 1 ? "1 sujet" : P.enCours + " sujets") : "",
        evangelisation: E.ames.length ? statsEvang(E, k).duMois + " / " + E.objectif : "",
        jeune: J.enCours && new Date(J.enCours.fin) > new Date() ? "En cours" : J.programme ? (avancementProgramme(J.programme, k).faits + " / " + avancementProgramme(J.programme, k).jours) : "",
        assemblee: pr ? (pr.dans === 0 ? (pr.reunion.heure || "Aujourd'hui") : JOURS_L[pr.reunion.jour].slice(0, 3)) : "",
        formation: l0 && l0.pages ? Math.round((l0.lues || 0) / l0.pages * 100) + " %" : ""
      };
    }
    return { afficher: afficher, resume: resume, ESPACES: ESPACES, h: h };
  }

  var api = { logique: logique, creer: creer, ESPACES: ESPACES };
  racine.Espaces = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
