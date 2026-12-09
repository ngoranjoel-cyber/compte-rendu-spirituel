/* Messages, notifications et annonces de l'assemblée.
   - Messages : le disciple et son faiseur de disciple, le membre et le dirigeant de son assemblée s'écrivent.
   - Notifications (la cloche de l'en-tête) : nouveau message, objectifs fixés, nouveau disciple, annonce.
   - Annonces : le dirigeant les publie, tous les membres de l'assemblée les voient dans « Vie de l'assemblée ».
   Tout passe par le serveur (supabase/maj-messages.sql). Tant que ce fichier n'est pas lancé, rien ne s'affiche. */
(function (racine) {
  "use strict";

  /* Combien de jours de suite se terminent aujourd'hui (ou hier, si aujourd'hui n'est pas encore fait). */
  function serie(fait, aujourdhui, max) {
    max = max || 400;
    var d = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate(), 12), n = 0;
    if (!fait(d)) d.setDate(d.getDate() - 1);
    while (n < max && fait(d)) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  /* Le serveur n'a pas encore la fonction ou la table (fichier SQL pas lancé). */
  function absent(e) { return !!e && (e.code === "PGRST202" || e.code === "PGRST205" || e.code === "42P01" || e.code === "42883" || e.statut === 404); }

  var RELATIONS = { faiseur: "Mon faiseur de disciple", disciple: "Mon disciple", dirigeant: "Dirigeant de l'assemblée", membre: "Membre de l'assemblée", ancien: "Conversation" };
  var ENCOURAGEMENTS = {
    haut: ["Merci pour votre suivi.", "Je vous ai envoyé mon compte rendu.", "Pouvez-vous prier pour moi ?"],
    bas: ["Bravo pour ta semaine !", "Courage, je prie pour toi.", "N'oublie pas ta RDQD aujourd'hui.", "Comment se passe ta marche avec Dieu ?"]
  };
  var ICONES = { message: "message", objectifs: "target", disciple: "user-check", annonce: "megaphone" };

  function creer(o) {
    var C = o.C, $ = o.$;
    var etat = { actif: false, absent: false, notifs: [], convs: null, avec: null, fil: [], nonLus: 0, msgNonLus: 0, annonces: null, minuterie: null, filMinuterie: null };

    function h(tag, a) {
      var e = document.createElement(tag);
      Object.keys(a || {}).forEach(function (k) {
        var v = a[k];
        if (v === null || v === undefined || v === false) return;
        if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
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
    /* Texte écrit par une personne : jamais traduit. */
    function libre(tag, cls, t) { return h(tag, { "class": (cls ? cls + " " : "") + "sans-trad", translate: "no" }, t); }
    function ic(n) { return o.icone(n); }
    /* Les zones de texte ne sont pas traduites automatiquement : leurs indications le sont ici. */
    function tr(s) { return o.traduire ? o.traduire(s) : s; }
    function initiales(nom) { var m = String(nom || "").trim().split(/\s+/); return ((m[0] || "").charAt(0) + (m.length > 1 ? m[m.length - 1].charAt(0) : "")).toUpperCase() || "?"; }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    /* « à l'instant », « il y a 5 min », « 14:32 », « hier », « 3 déc. » */
    function quand(iso) {
      if (!iso) return "";
      var d = new Date(iso), m = Math.round((Date.now() - d.getTime()) / 60000), auj = new Date();
      if (m < 1) return "à l'instant";
      if (m < 60) return "il y a " + m + " min";
      var hier = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() - 1);
      if (d.toDateString() === auj.toDateString()) return pad(d.getHours()) + ":" + pad(d.getMinutes());
      if (d.toDateString() === hier.toDateString()) return "hier";
      return d.getDate() + " " + o.MOIS_C[d.getMonth()];
    }
    function connecte() { return !!(C.actif && C.session() && o.enLigne()); }

    /* ---------- La cloche ---------- */
    var panneau = null;
    function cloches() { return Array.prototype.slice.call(document.querySelectorAll(".cloche")); }
    function majCloches() {
      var n = etat.nonLus;
      cloches().forEach(function (b) {
        b.hidden = !etat.actif;
        var p = b.querySelector(".pastille-notif");
        p.hidden = !n; p.textContent = n > 9 ? "9+" : String(n);
        b.setAttribute("aria-label", n ? "Notifications : " + n + " non lues" : "Notifications");
      });
      Array.prototype.forEach.call(document.querySelectorAll(".nb-messages"), function (s) { s.hidden = !etat.msgNonLus; s.textContent = String(etat.msgNonLus); });
      Array.prototype.forEach.call(document.querySelectorAll(".nav-messages, .lat-cloche"), function (x) { x.hidden = !etat.actif; });
      var bm = document.getElementById("barreMessages"), em = document.getElementById("eMessages");
      if (bm) bm.hidden = !etat.actif;
      if (em) em.textContent = etat.msgNonLus ? (etat.msgNonLus === 1 ? "1 message non lu" : etat.msgNonLus + " messages non lus") : "Faiseur, disciples, dirigeant";
      if (panneau && !panneau.hidden) dessinerPanneau();
    }
    function charger() {
      if (!connecte() || etat.absent) { etat.actif = false; majCloches(); return Promise.resolve(); }
      return Promise.all([C.notifications.liste(), C.messages.conversations()]).then(function (r) {
        etat.actif = true;
        etat.notifs = r[0];
        etat.convs = r[1];
        etat.nonLus = r[0].filter(function (x) { return !x.lu; }).length;
        etat.msgNonLus = r[1].reduce(function (s, c) { return s + (c.non_lus || 0); }, 0);
        majCloches();
        if (o.vueActuelle() === "messages" && !etat.avec) afficher();
      }, function (e) {
        if (absent(e)) { etat.absent = true; etat.actif = false; majCloches(); }
      });
    }
    function demarrer() {
      clearInterval(etat.minuterie);
      etat.absent = false;
      charger();
      etat.minuterie = setInterval(function () { if (!document.hidden) charger(); }, 60000);
    }
    function arreter() {
      clearInterval(etat.minuterie); clearInterval(etat.filMinuterie);
      etat.actif = false; etat.notifs = []; etat.convs = null; etat.avec = null; etat.nonLus = 0; etat.msgNonLus = 0; etat.annonces = null;
      fermerPanneau(); majCloches();
    }
    function ouvrirPanneau() {
      if (!panneau) {
        panneau = h("div", { "class": "panneau-notifs", role: "dialog", "aria-label": "Notifications", hidden: true });
        document.body.appendChild(panneau);
        document.addEventListener("click", function (e) {
          if (!panneau.hidden && !panneau.contains(e.target) && !e.target.closest(".cloche")) fermerPanneau();
        });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape") fermerPanneau(); });
      }
      dessinerPanneau();
      panneau.hidden = false;
      charger();
    }
    function fermerPanneau() { if (panneau) panneau.hidden = true; }
    function basculer() { if (panneau && !panneau.hidden) fermerPanneau(); else ouvrirPanneau(); }
    function suivre(n) {
      fermerPanneau();
      if (!n.lu) C.notifications.lues(n.id).then(charger, function () {});
      if (n.genre === "message") { ouvrirConversation(n.lien); return; }
      o.aller(n.genre === "objectifs" ? "semaine" : n.genre === "disciple" ? "suivi" : "assemblee");
    }
    function dessinerPanneau() {
      panneau.textContent = "";
      var tete = h("div", { "class": "pn-tete" }, h("b", {}, "Notifications"),
        etat.nonLus ? h("button", { type: "button", "class": "lien", onclick: function () { C.notifications.lues().then(charger); } }, "Tout marquer comme lu") : null);
      var msg = h("button", { type: "button", "class": "pn-messages", onclick: function () { fermerPanneau(); o.aller("messages"); } },
        h("span", { "class": "pic petit violet" }, ic("message")), h("span", { "class": "pn-txt" }, h("b", {}, "Mes messages"),
          h("small", {}, etat.msgNonLus ? (etat.msgNonLus === 1 ? "1 message non lu" : etat.msgNonLus + " messages non lus") : "Écrire à mon faiseur, mes disciples, mon dirigeant")),
        ic("right"));
      var liste = etat.notifs.length ? h("div", { "class": "pn-liste" }, etat.notifs.slice(0, 30).map(function (n) {
        return h("button", { type: "button", "class": "pn-item" + (n.lu ? "" : " neuf"), onclick: function () { suivre(n); } },
          h("span", { "class": "pic petit " + (n.genre === "message" ? "violet" : n.genre === "annonce" ? "bleu" : n.genre === "disciple" ? "orange" : "vert") }, ic(ICONES[n.genre] || "bell")),
          h("span", { "class": "pn-txt" }, n.genre === "message" ? libre("span", "", n.texte) : h("span", {}, n.texte), h("small", {}, quand(n.cree_le))));
      })) : h("p", { "class": "pn-vide" }, "Aucune notification pour le moment.");
      ajouter(panneau, [tete, msg, liste]);
    }

    /* ---------- Messages ---------- */
    function ouvrirConversation(id) {
      etat.avec = id || null;
      if (o.vueActuelle() === "messages") afficher(); else o.aller("messages");
    }
    function fermerConversation() { etat.avec = null; clearInterval(etat.filMinuterie); afficher(); }
    function contact(id) { return (etat.convs || []).filter(function (c) { return c.personne === id; })[0] || null; }

    function afficher() {
      var boite = $("ms");
      if (!boite) return;
      o.titres("Messages", etat.msgNonLus ? (etat.msgNonLus === 1 ? "1 non lu" : etat.msgNonLus + " non lus") : "");
      boite.textContent = "";
      if (!connecte()) { boite.appendChild(h("section", { "class": "carte" }, h("p", { "class": "aide" }, "Les messages demandent un compte en ligne et une connexion à internet."))); return; }
      if (etat.absent) { boite.appendChild(h("section", { "class": "carte" }, h("p", { "class": "aide" }, "La messagerie n'est pas encore installée sur le serveur : lancez le fichier supabase/maj-messages.sql."))); return; }
      if (etat.convs === null) { boite.appendChild(h("p", { "class": "aide" }, "Chargement…")); charger().then(function () { if (etat.convs !== null) afficher(); }); return; }
      boite.className = "ms" + (etat.avec ? " ms-fil-ouvert" : "");
      boite.appendChild(listeConversations());
      boite.appendChild(etat.avec ? filConversation() : h("section", { "class": "carte ms-fil ms-fil-vide" }, h("span", { "class": "pic violet" }, ic("message")), h("p", { "class": "aide" }, "Choisissez une personne pour lire vos échanges et lui écrire.")));
      if (!etat.avec && window.matchMedia && window.matchMedia("(min-width: 960px)").matches && etat.convs.length && etat.convs[0].dernier) {
        etat.avec = etat.convs[0].personne; afficher();
      }
    }
    function listeConversations() {
      var c = etat.convs;
      return h("section", { "class": "carte ms-liste" },
        h("h2", {}, "Mes contacts"),
        c.length ? c.map(function (x) {
          return h("button", { type: "button", "class": "ms-contact" + (x.personne === etat.avec ? " actif" : "") + (x.non_lus ? " neuf" : ""), onclick: function () { ouvrirConversation(x.personne); } },
            h("span", { "class": "avatar " + o.couleurDe(x.nom) }, initiales(x.nom)),
            h("span", { "class": "ms-c-txt" }, libre("b", "", x.nom), h("small", {}, RELATIONS[x.relation] || ""),
              x.dernier ? h("span", { "class": "ms-apercu" }, x.de_moi ? h("span", {}, "Vous :") : null, x.de_moi ? " " : null, libre("span", "", x.dernier)) : null),
            h("span", { "class": "ms-c-droite" }, x.dernier_le ? h("small", {}, quand(x.dernier_le)) : null, x.non_lus ? h("span", { "class": "ms-badge" }, String(x.non_lus)) : null));
        }) : h("p", { "class": "aide" }, "Vous pourrez écrire à votre faiseur de disciple, à vos disciples et aux dirigeants de votre assemblée dès que vous en aurez."));
    }
    function filConversation() {
      var x = contact(etat.avec) || { personne: etat.avec, nom: "", relation: "ancien" };
      var zone = h("div", { "class": "ms-bulles", "aria-live": "polite" }, h("p", { "class": "aide" }, "Chargement…"));
      var champ = h("textarea", { rows: "2", maxlength: "1000", placeholder: tr("Écrire un message…"), "aria-label": tr("Message") });
      var msg = h("p", { "class": "msg", role: "status" });
      var envoyer = h("button", { type: "submit", "class": "btn vert ms-envoyer", "aria-label": "Envoyer" }, ic("right"), h("span", {}, "Envoyer"));
      var form = h("form", { "class": "ms-saisie", autocomplete: "off" }, champ, envoyer);
      function partir(t) {
        t = String(t || "").trim();
        if (!t) { champ.focus(); return; }
        envoyer.disabled = true; msg.textContent = "";
        C.messages.envoyer(x.personne, t).then(function () { champ.value = ""; return chargerFil(zone, x); }, function (e) { msg.textContent = e.message; })
          .then(function () { envoyer.disabled = false; champ.focus(); charger(); });
      }
      form.addEventListener("submit", function (e) { e.preventDefault(); partir(champ.value); });
      champ.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); partir(champ.value); } });
      var bas = x.relation === "disciple" || x.relation === "membre";
      var puces = h("div", { "class": "ms-puces" }, (bas ? ENCOURAGEMENTS.bas : ENCOURAGEMENTS.haut).map(function (t) {
        return h("button", { type: "button", "class": "ms-puce", onclick: function () { partir(o.traduire ? o.traduire(t) : t); } }, t);
      }));
      var carte = h("section", { "class": "carte ms-fil" },
        h("div", { "class": "ms-fil-tete" },
          h("button", { type: "button", "class": "btn-rond ms-retour", "aria-label": "Retour aux contacts", onclick: fermerConversation }, ic("left")),
          h("span", { "class": "avatar " + o.couleurDe(x.nom) }, initiales(x.nom)),
          h("div", {}, libre("b", "", x.nom || "…"), h("small", {}, RELATIONS[x.relation] || ""))),
        zone, puces, form, msg);
      chargerFil(zone, x);
      clearInterval(etat.filMinuterie);
      etat.filMinuterie = setInterval(function () {
        if (o.vueActuelle() !== "messages" || etat.avec !== x.personne) { clearInterval(etat.filMinuterie); return; }
        if (!document.hidden) chargerFil(zone, x, true);
      }, 15000);
      return carte;
    }
    function chargerFil(zone, x, discret) {
      return C.messages.fil(x.personne).then(function (l) {
        var avant = etat.fil.length && etat.avec === x.personne ? etat.fil[etat.fil.length - 1].id : null;
        etat.fil = l;
        if (discret && l.length && avant === l[l.length - 1].id) return;
        dessinerFil(zone, l, x);
        if (l.some(function (m) { return m.de === x.personne && !m.lu_le; })) C.messages.lus(x.personne).then(charger, function () {});
      }, function (e) { zone.textContent = ""; zone.appendChild(h("p", { "class": "msg err" }, e.message)); });
    }
    function dessinerFil(zone, l, x) {
      zone.textContent = "";
      if (!l.length) { zone.appendChild(h("p", { "class": "aide ms-premier" }, "Aucun message pour le moment. Écrivez le premier !")); return; }
      var jourPrec = "";
      l.forEach(function (m) {
        var d = new Date(m.cree_le), j = d.toDateString();
        if (j !== jourPrec) { jourPrec = j; zone.appendChild(h("div", { "class": "ms-jour" }, d.getDate() + " " + o.MOIS[d.getMonth()] + " " + d.getFullYear())); }
        var moi = m.de !== x.personne;
        zone.appendChild(h("div", { "class": "ms-bulle " + (moi ? "moi" : "lui") }, libre("p", "", m.texte),
          h("small", {}, pad(d.getHours()) + ":" + pad(d.getMinutes()), moi && m.lu_le ? [" · ", "Lu"] : null)));
      });
      zone.scrollTop = zone.scrollHeight;
    }

    /* ---------- Annonces de l'assemblée (dans « Vie de l'assemblée ») ---------- */
    function carteAnnonces(boite) {
      if (!connecte() || etat.absent || !o.monAssemblee()) return;
      var dirigeant = o.estDirigeant();
      var carte = h("section", { "class": "ep-carte an-carte" },
        h("h2", { "class": "ep-titre" }, h("span", { "class": "ep-pic" }, ic("megaphone")), "Annonces du dirigeant"),
        h("p", { "class": "ep-vide" }, "Chargement…"));
      var corps = boite.querySelector(".ep-corps");
      if (corps) corps.insertBefore(carte, corps.firstChild); else boite.appendChild(carte);
      C.annonces.liste().then(function (l) {
        etat.annonces = l;
        var cont = [];
        cont.push(h("h2", { "class": "ep-titre" }, h("span", { "class": "ep-pic" }, ic("megaphone")), "Annonces du dirigeant"));
        if (!l.length) cont.push(h("p", { "class": "ep-vide" }, dirigeant ? "Publiez une annonce : tous les membres la verront et seront prévenus." : "Aucune annonce de votre dirigeant pour le moment."));
        l.forEach(function (a) {
          cont.push(h("article", { "class": "ep-ligne an-ligne" }, h("span", { "class": "ep-trait", style: "background:#F2546A" }),
            h("div", { "class": "ep-ligne-txt" }, libre("b", "", a.texte),
              h("small", {}, a.quand ? [o.dateLongue(new Date(a.quand + "T12:00:00")), " · "] : null, libre("span", "", a.auteur_nom), " · ", quand(a.cree_le))),
            dirigeant ? h("button", { type: "button", "class": "ep-mini rouge", "aria-label": "Retirer", title: "Retirer", onclick: function () {
              o.confirmer("Retirer cette annonce ?", "Elle disparaîtra pour tous les membres.", "Retirer").then(function (ok) {
                if (ok) C.annonces.supprimer(a.id).then(function () { o.rafraichir(); }, function (e) { alert(e.message); });
              });
            } }, ic("trash")) : null));
        });
        if (dirigeant) {
          var texte = h("textarea", { name: "texte", rows: "2", maxlength: "500", placeholder: tr("Ex. : Veillée de prière vendredi à 21 h") });
          var date = h("input", { name: "quand", type: "date" });
          var msg = h("p", { "class": "ep-msg", role: "status" });
          var form = h("form", { novalidate: true, "class": "an-form" },
            h("label", { "class": "ep-champ" }, h("span", {}, "Annonce pour toute l'assemblée"), texte),
            h("label", { "class": "ep-champ" }, h("span", {}, "Date de l'évènement (facultatif)"), date),
            h("div", { "class": "ep-actions" }, h("button", { type: "submit", "class": "ep-btn plein" }, ic("megaphone"), "Publier")), msg);
          form.addEventListener("submit", function (e) {
            e.preventDefault();
            var t = texte.value.trim();
            if (t.length < 2) { msg.textContent = "Écrivez l'annonce."; return; }
            C.annonces.publier(t, date.value || null).then(function () { o.rafraichir(); }, function (er) { msg.textContent = er.message; });
          });
          cont.push(h("details", { "class": "ep-ajout", open: !l.length }, h("summary", {}, ic("plus"), "Publier une annonce"), form));
        }
        carte.textContent = "";
        ajouter(carte, cont);
      }, function (e) { if (absent(e)) { etat.absent = true; carte.remove(); } else carte.querySelector(".ep-vide").textContent = e.message; });
    }

    return {
      demarrer: demarrer, arreter: arreter, charger: charger, basculer: basculer, afficher: afficher,
      ouvrirConversation: ouvrirConversation, carteAnnonces: carteAnnonces,
      actif: function () { return etat.actif; }
    };
  }

  var api = { creer: creer, serie: serie, absent: absent };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.Liens = api;
})(typeof self !== "undefined" ? self : this);
