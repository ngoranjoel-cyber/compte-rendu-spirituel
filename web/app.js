/* Compte rendu spirituel : écrans, navigation, saisie, synchronisation, impression. */
(function(){
"use strict";
var XL=self.CompteRenduXL,RP=self.CompteRenduRapport;
var NOMS_L=self.I18N?I18N.noms():null;
var MOIS=NOMS_L?NOMS_L.mois:["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
var MOIS_C=NOMS_L?NOMS_L.moisC:["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."];
var JOURS=NOMS_L?NOMS_L.jours:["Dim","Lun","Mar","Mer","Jeu","Ven","Sam"];
var JOURS_L=NOMS_L?NOMS_L.joursL:["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"];
/* Les rangées de « Ma journée » : champ, libellé, icône, couleur, type (min, n, b, h), unité, sigle */
var SECTIONS_JOUR=[
  {id:"sec-prier",titre:"Prière",icone:"heart",couleur:"rose",aide:"en heures : minutes",lignes:[
    ["faiseur","Pour mon faiseur","user-check","violet","min","min","de disciple"],
    ["moi","Pour moi","user","bleu","min","min",""],
    ["autre","Pour les autres","users","vert","min","min",""],
    ["pg","Prière en groupe","group","orange","min","min","PG"]]},
  {id:"sec-mediter",titre:"Méditation",icone:"book-open",couleur:"bleu",aide:"",lignes:[
    ["rdqd","Rencontre dynamique quotidienne avec Dieu","sun","bleu","min","min","RDQD"],
    ["chapitres","Chapitres lus","book","violet","n","chap.","Bible"],
    ["lectureMin","Lecture biblique","book-open","vert","min","min","temps"],
    ["lc","Lecture chrétienne","bookmark","orange","min","min","LC"]]},
  {id:"sec-precher",titre:"Évangélisation",icone:"megaphone",couleur:"vert",aide:"",lignes:[
    ["ev","Évangélisés","megaphone","rose","n","pers.","EV · personnes"]]},
  {id:"sec-autres",titre:"Jeûne et repos",icone:"moon",couleur:"violet",aide:"",lignes:[
    ["jc","Jeûne complet","flame","rose","b","","JC"],
    ["jp","Jeûne partiel","drop","orange","b","","JP"],
    ["rs","RS","clock","ardoise","min","min",""],
    ["sommeil","Sommeil","moon","violet","h","","heures : minutes"]]}
];
var CHAMPS=[];
/* Rubriques modifiables : celles d'origine peuvent être retirées, d'autres ajoutées (réglage « reglages/rubriques »). */
var EDITABLES={"sec-prier":"prier","sec-mediter":"mediter","sec-autres":"autres"};
var ICONE_TYPE={min:"clock",n:"target",b:"check"},TYPES_RUBRIQUE={min:"Durée (h:mm)",n:"Nombre",b:"Oui / non"};
var cacheRubriques=null,sectionEnEdition="",signatureRubriques="";
function rubriques(){
  if(cacheRubriques)return cacheRubriques;
  var r=lire("reglages/rubriques")||{},a=r.ajoutees||{};
  cacheRubriques={masquees:Array.isArray(r.masquees)?r.masquees:[],ajoutees:{prier:a.prier||[],mediter:a.mediter||[],autres:a.autres||[]}};
  return cacheRubriques;
}
function enregistrerRubriques(r){cacheRubriques=null;ecrire("reglages/rubriques",{masquees:r.masquees,ajoutees:r.ajoutees});}
function lignesDe(sec){
  var r=rubriques(),cat=EDITABLES[sec.id];
  var l=sec.lignes.filter(function(x){return !cat||r.masquees.indexOf(x[0])<0;});
  if(cat)r.ajoutees[cat].forEach(function(a){l.push([a.id,a.nom,ICONE_TYPE[a.type]||"clock","violet",a.type,a.type==="n"?"":"min","",true]);});
  return l;
}
/* Minutes des rubriques ajoutées d'une catégorie, pour une journée. */
function minutesAjoutees(d,cat){var t=0;if(!d)return 0;rubriques().ajoutees[cat].forEach(function(a){if(a.type==="min")t+=n0(d[a.id]);});return t;}
function valeurAjoutee(d,cat){var v=false;if(!d)return false;rubriques().ajoutees[cat].forEach(function(a){if(a.type==="b"?d[a.id]:n0(d[a.id])>0)v=true;});return v;}
var PROFIL_LOCAL=["nom","prenoms","contact","zone","assemblee","faiseur"];
var DONS_DEFAUT=[{nom:"Dîme",pct:10},{nom:"FMI",pct:0.5},{nom:"FMN",pct:0.5},{nom:"FE"},{nom:"FG"},{nom:"RTVC"}];
var PASTELS=["bleu","violet","vert","orange","rose"];
var natif=window.Android||null;
/* Police Congenial : chargée depuis Adobe Fonts quand config.js donne le code du projet web. */
(function(){var k=(window.CONFIG_COMPTE||{}).kitAdobe;if(k&&/^[a-z0-9]{5,12}$/i.test(k)){var l=document.createElement("link");l.rel="stylesheet";l.href="https://use.typekit.net/"+k+".css";document.head.appendChild(l);}})();
var $=function(id){return document.getElementById(id);};
function pad(n){return (n<10?"0":"")+n;}
var cleJour=XL.cle;
function cleMois(a,m){return a+"-"+pad(m);}
var hm=RP.hm;
function n0(v){var n=Number(v);return isFinite(n)?n:0;}
function el(tag,attrs,txt){var e=document.createElement(tag);for(var k in attrs||{})e.setAttribute(k,attrs[k]);if(txt!==undefined)e.textContent=txt;return e;}
var SVG="http://www.w3.org/2000/svg";
function icone(nom){var s=document.createElementNS(SVG,"svg");s.setAttribute("class","ic");s.setAttribute("aria-hidden","true");var u=document.createElementNS(SVG,"use");u.setAttribute("href","#i-"+nom);s.appendChild(u);return s;}
function pastille(nom,couleur,petit){var s=el("span",{"class":"pic "+couleur+(petit?" petit":"")});s.appendChild(icone(nom));return s;}
function dire(id,txt,genre){$(id).textContent=txt||"";$(id).className="msg"+(genre==="err"||genre===true?" err":genre==="ok"?" ok":"");}
function maj(s){return s.charAt(0).toUpperCase()+s.slice(1);}
function nomComplet(p){return ((p&&p.nom||"")+" "+(p&&p.prenoms||"")).trim();}
function initiales(p){var a=(p&&p.prenoms||"").trim().charAt(0),b=(p&&p.nom||"").trim().charAt(0);return ((a||"")+(b||"")).toUpperCase()||"?";}
function couleurDe(t){var h=0;t=String(t||"");for(var i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))>>>0;return PASTELS[h%PASTELS.length];}
function occuper(bouton,promesse){
  bouton.disabled=true;
  return promesse.then(function(r){bouton.disabled=false;return r;},function(e){bouton.disabled=false;throw e;});
}

/* ---------- Compte en ligne (si config.js est rempli) ---------- */
var C=self.CompteEnLigne.creer({config:window.CONFIG_COMPTE||{},stockage:window.localStorage,fetch:function(u,o){return window.fetch(u,o);}});
var enLigne=C.actif;

/* ---------- Stockage sur l'appareil (une zone par compte) ---------- */
function racine(){var s=enLigne&&C.session();return s?"crs:"+s.id+":":"crs:";}
function lire(k){try{var v=localStorage.getItem(racine()+k);return v?JSON.parse(v):null;}catch(e){return null;}}
function ecrireLocal(k,v){localStorage.setItem(racine()+k,JSON.stringify(v));}
/* Enregistre sur l'appareil, puis programme l'envoi au serveur. */
function ecrire(k,v){ecrireLocal(k,v);if(enLigne&&C.session()){C.noter(k);planifierSynchro(2500);}}
var magasin={lire:lire,ecrire:function(k,v){try{ecrireLocal(k,v);}catch(e){}if(k==="reglages/rubriques")cacheRubriques=null;}};
function essayer(msgId,f,ok){
  try{f();if(ok)dire(msgId,ok,"ok");return true;}
  catch(e){dire(msgId,"L'enregistrement a échoué : la mémoire de l'appareil est pleine.","err");return false;}
}
function donneesJour(d){return lire("jours/"+cleJour(d));}

/* ---------- État ---------- */
var auj=new Date();auj.setHours(12,0,0,0);
var jour=new Date(auj);
var vueM={a:auj.getFullYear(),m:auj.getMonth()+1};
var profil=lire("reglages/profil");
var serveur={profil:null,assemblee:null,membres:[],charge:false};
var formSale=false,minuterieJour=null;
var lienRecuperation=false;

function inscrit(){return !!(profil&&profil.nom);}
function etat(d){
  d=d||{};
  var priere=n0(d.faiseur)+n0(d.moi)+n0(d.autre)+n0(d.pg)+minutesAjoutees(d,"prier");
  var e={prier:priere>0||valeurAjoutee(d,"prier"),mediter:n0(d.rdqd)>0||valeurAjoutee(d,"mediter"),precher:n0(d.ev)>0,priere:priere};
  e.nb=(e.prier?1:0)+(e.mediter?1:0)+(e.precher?1:0);
  return e;
}
function niveau(d){if(!d)return "";var e=etat(d);return e.nb===3?"complet":e.nb>0||Object.keys(d).length>1?"partiel":"";}
function signalerNatif(k,d){
  if(!natif)return;
  var e=etat(d);
  try{natif.marquerJour(k,e.prier,e.mediter,e.precher);}catch(err){}
}
/* La semaine (lundi à dimanche) qui contient une date, avec son numéro dans le mois de cette date. */
function semaineDe(d){
  var liste=XL.semainesDuMois(d.getFullYear(),d.getMonth()+1),k=cleJour(XL.lundiDe(d));
  for(var i=0;i<liste.length;i++)if(cleJour(liste[i].lundi)===k)return liste[i];
  return liste[0];
}
function libelleSemaine(s){
  var deb=s.jours[0],fin=s.jours[6];
  return "Du "+deb.getDate()+(deb.getMonth()!==fin.getMonth()?" "+MOIS[deb.getMonth()]:"")+" au "+fin.getDate()+" "+MOIS[fin.getMonth()]+" · semaine "+s.numero;
}

/* ---------- Fenêtre de confirmation ---------- */
function confirmer(titre,texte,libelle){
  var d=$("dialogue");
  $("dialogueTitre").textContent=titre;$("dialogueTexte").textContent=texte;$("dialogueOui").textContent=libelle||"Confirmer";
  return new Promise(function(ok){
    function fin(){d.removeEventListener("close",fin);ok(d.returnValue==="oui");}
    d.returnValue="";d.addEventListener("close",fin);
    if(typeof d.showModal==="function")d.showModal();else ok(true);
  });
}

/* ---------- Synchronisation ---------- */
var minuterie=null;
function planifierSynchro(delai){clearTimeout(minuterie);minuterie=setTimeout(synchroniser,delai);}
function synchroniser(){
  if(!enLigne||!C.session())return Promise.resolve();
  majEtatSynchro("encours");
  return C.synchroniser(magasin).then(function(b){
    majEtatSynchro();
    if(b.recus&&!formSale&&$("apercu").hidden)rafraichirVue();
  },function(e){majEtatSynchro(e);});
}
function heureCourte(iso){var d=new Date(iso);return isNaN(d)?"":pad(d.getHours())+":"+pad(d.getMinutes());}
function majEtatSynchro(info){
  var ids=["etatSynchro","etatSynchroProfil","etatSynchroLateral"];
  if(!enLigne||!C.session()){ids.forEach(function(id){$(id).hidden=true;});return;}
  var n=C.enAttente(),der=C.derniereSynchro(),t,c="";
  if(info&&info.code==="reseau"||navigator.onLine===false){t="Hors connexion"+(n?" : "+n+" saisie"+(n>1?"s":"")+" à envoyer":" : vos saisies sont gardées sur l'appareil");c="horsligne";}
  else if(info&&info.message){t="Synchronisation impossible : "+info.message;c="err";}
  else if(info==="encours"||n){t=n?n+" saisie"+(n>1?"s":"")+" en cours d'envoi":"Synchronisation…";c="attente";}
  else t=der?"Synchronisé à "+heureCourte(der):"Synchronisé";
  ids.forEach(function(id){$(id).textContent=t;$(id).className="synchro "+c;$(id).hidden=false;});
}

/* ---------- Compte : profil, assemblée, membres ---------- */
function construireProfil(){
  var p=serveur.profil||{},a=serveur.assemblee,f=null;
  serveur.membres.forEach(function(m){if(m.id===p.faiseur_id)f=m;});
  var disciples=(serveur.visibles&&serveur.visibles.length?serveur.visibles:serveur.membres).filter(function(m){return m.faiseur_id===p.id&&m.id!==p.id;}).length;
  var lien=(serveur.liens||{})[p.id]||{};
  profil={id:p.id,nom:p.nom||"",prenoms:p.prenoms||"",contact:p.contact||"",zone:p.zone||"",
    assemblee:(a&&a.nom)||p.assemblee_nom||"",assembleeLiee:!!p.assemblee_id,
    faiseur:f?nomComplet(f):(lien.faiseur||p.faiseur_nom||""),faiseurId:p.faiseur_id||null,faiseurAilleurs:!!(p.faiseur_id&&!f),
    role:p.role||"membre",disciples:disciples,code:(a&&a.code)||""};
  magasin.ecrire("reglages/profil",profil);
}
function chargerCompte(){
  return Promise.all([C.monProfil(),C.assemblee.mienne()]).then(function(r){
    serveur.profil=r[0];serveur.assemblee=r[1];
    if(!serveur.profil)throw new Error("Profil introuvable. Réessayez dans un instant.");
    return serveur.profil.assemblee_id?C.assemblee.membres():[];
  }).then(function(m){
    serveur.membres=m||[];
    /* Faiseur ou disciples d'une autre assemblée : connus grâce aux profils visibles et à liens_visibles
       (si le serveur n'a pas encore la mise à jour, on continue sans). */
    return Promise.all([C.profilsVisibles().catch(function(){return [];}),C.liensVisibles().catch(function(){return [];})]);
  }).then(function(r){
    serveur.visibles=r[0];serveur.liens={};r[1].forEach(function(l){serveur.liens[l.personne]=l;});
    serveur.charge=true;construireProfil();majIdentite();
  });
}
/* Étape à afficher avant l'application : null si tout est prêt. */
function etapeAccueil(){
  if(!enLigne)return inscrit()?null:"profil";
  if(!C.session())return "connexion";
  if(!profil||!profil.id)return "chargement";
  if(!profil.nom||!profil.contact)return "identite";
  if(!profil.assemblee)return "assemblee";
  if(profil.assembleeLiee&&!profil.faiseur&&profil.role!=="responsable"&&!lire("reglages/faiseurPlusTard"))return "faiseur";
  return null;
}
function demarrerSession(){
  profil=lire("reglages/profil");
  route();
  chargerCompte().then(function(){route();LI.demarrer();},function(e){
    if(!profil||!profil.id){dire("msgChargement",e.message,"err");$("reessayerChargement").hidden=false;}
  }).then(function(){return synchroniser();}).then(function(){majIdentite();if(lire("reglages/photoEnAttente"))return envoyerPhoto().then(function(){},function(){});});
}
function suiviPermis(){return !!(enLigne&&profil&&(profil.role==="responsable"||profil.disciples>0));}
/* ---------- Photo de profil : petit carré JPEG gardé avec le compte et visible du faiseur.
   Elle part par un envoi à part, hors de la file des saisies : un refus du serveur ne bloque jamais les comptes rendus. ---------- */
var CLE_PHOTO="profil/photo",editionInfos=false;
function maPhoto(){var p=lire(CLE_PHOTO);return p&&p.img||"";}
function poserAvatar(e,p,photo){
  e.classList.toggle("photo",!!photo);
  e.style.backgroundImage=photo?"url("+photo+")":"";
  e.textContent=photo?"":initiales(p);
}
function reduirePhoto(fichier){
  return new Promise(function(ok,ko){
    if(!fichier||!/^image\//.test(fichier.type||"")){ko(new Error("Choisissez une image (photo JPEG ou PNG)."));return;}
    var url=URL.createObjectURL(fichier),img=new Image();
    img.onload=function(){
      /* Le serveur limite chaque entrée à 16 ko : on réduit jusqu'à tenir sous 11 000 caractères. */
      var c=Math.min(img.naturalWidth,img.naturalHeight),essais=[[220,.82],[220,.7],[200,.6],[170,.6],[150,.5],[120,.5]],r="";
      for(var i=0;i<essais.length;i++){
        var T=essais[i][0],cv=document.createElement("canvas");cv.width=cv.height=T;
        var g=cv.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,T,T);
        g.drawImage(img,(img.naturalWidth-c)/2,(img.naturalHeight-c)/2,c,c,0,0,T,T);
        r=cv.toDataURL("image/jpeg",essais[i][1]);if(r.length<11000)break;
      }
      URL.revokeObjectURL(url);ok(r);
    };
    img.onerror=function(){URL.revokeObjectURL(url);ko(new Error("Cette image ne peut pas être lue."));};
    img.src=url;
  });
}
function envoyerPhoto(){
  if(!(enLigne&&C.session()))return Promise.resolve();
  var v=lire(CLE_PHOTO);if(!v)return Promise.resolve();
  return C.envoyerEntree(CLE_PHOTO,v).then(function(){ecrireLocal("reglages/photoEnAttente",false);},function(e){ecrireLocal("reglages/photoEnAttente",true);throw e;});
}
function changerPhoto(entree){
  var f=entree.files&&entree.files[0];entree.value="";if(!f)return;
  dire("msgPhoto","Préparation de la photo…");
  reduirePhoto(f).then(function(img){
    if(!essayer("msgPhoto",function(){ecrireLocal(CLE_PHOTO,{img:img,maj:new Date().toISOString()});}))return;
    majIdentite();afficherCarteMoi();
    if(!(enLigne&&C.session())){dire("msgPhoto","Photo enregistrée","ok");return;}
    dire("msgPhoto","Envoi de la photo…");
    envoyerPhoto().then(function(){dire("msgPhoto","Photo enregistrée","ok");},function(){dire("msgPhoto","Photo gardée sur cet appareil : elle sera envoyée dès que le serveur l'acceptera.");});
  },function(e){dire("msgPhoto",e.message,"err");});
}
function retirerPhoto(){
  if(essayer("msgPhoto",function(){ecrireLocal(CLE_PHOTO,{img:"",maj:new Date().toISOString()});},"Photo retirée")){majIdentite();afficherCarteMoi();envoyerPhoto().catch(function(){});}
}
function afficherCarteMoi(){
  var p=profil||{},ph=maPhoto();
  $("avatarProfil").className="avatar geant "+couleurDe(nomComplet(p));poserAvatar($("avatarProfil"),p,ph);
  $("moiNom").textContent=nomComplet(p)||"Mon profil";
  $("moiSous").textContent=[p.role==="responsable"?"Dirigeant d'assemblée":(p.disciples?"Faiseur de disciple":"Membre"),p.assemblee].filter(Boolean).join(" · ");
  $("retirerPhoto").hidden=!ph;
  $("carteMoi").hidden=!inscrit();
  var inf=$("moiInfos");inf.textContent="";
  [["phone",p.contact],["home",p.zone],["user-check",p.faiseur?"Faiseur : "+p.faiseur:""]].forEach(function(x){
    if(!x[1])return;var pu=el("span",{"class":"puce"});pu.appendChild(icone(x[0]));pu.appendChild(document.createTextNode(x[1]));inf.appendChild(pu);});
}

/* Nom, initiales, assemblée et entrée « disciples » dans les menus. */
function majIdentite(){
  var p=profil||{},ini=initiales(p),coul=couleurDe(nomComplet(p));
  var ph=maPhoto();
  ["avatarEntete","avatarLateral"].forEach(function(id){$(id).className="avatar"+(id==="avatarLateral"?" petit ":" ")+coul;poserAvatar($(id),p,ph);});
  $("nomLateral").textContent=nomComplet(p)||"Mon profil";
  $("assembleeLaterale").textContent=p.assemblee||"";
  var s=suiviPermis(),titre=p.role==="responsable"?"Mon assemblée":"Mes disciples";
  Array.prototype.forEach.call(document.querySelectorAll(".nav-suivi"),function(b){b.hidden=!s;});
  Array.prototype.forEach.call(document.querySelectorAll(".nom-suivi"),function(e){e.textContent=e.closest(".onglets-bas")?(p.role==="responsable"?"Assemblée":"Disciples"):titre;});
}

/* ---------- Vue : connexion ---------- */
function montrerFormConnexion(quel){
  $("formConnexion").hidden=quel!=="connexion";$("formOubli").hidden=quel!=="oubli";$("formInscription").hidden=quel!=="inscription";
  $("ongletConnexion").setAttribute("aria-selected",String(quel!=="inscription"));
  $("ongletInscription").setAttribute("aria-selected",String(quel==="inscription"));
  $("onglets2").setAttribute("data-actif",quel==="inscription"?"inscription":"connexion");
}
var MIN_MDP=C.MIN_MOT_DE_PASSE||4;
function memoriserConnexion(){
  try{
    localStorage.setItem("crs:dejaConnecte","1");
    if($("c-rester").checked)localStorage.removeItem("crs:sessionTemporaire");
    else{localStorage.setItem("crs:sessionTemporaire","1");sessionStorage.setItem("crs:ouvert","1");}
  }catch(e){}
}
/* Jauge du mot de passe : 4 caractères suffisent, plus long et varié c'est mieux. */
function majForceMdp(v){
  var n=v.length,score=0,lettres=/[a-zA-Z]/.test(v),chiffres=/\d/.test(v),autres=/[^A-Za-z0-9]/.test(v)||(/[a-z]/.test(v)&&/[A-Z]/.test(v));
  if(n>0)score=n<MIN_MDP?1:2;
  if(n>=6&&lettres&&chiffres)score=3;
  if(n>=8&&lettres&&chiffres&&autres)score=4;
  var niveaux=[["","#8e8b82",""],["Trop court","#b45309","#d97706"],["Correct","#b45309","#f59e0b"],["Bon","#047857","#059669"],["Excellent","#14532d","#14532d"]];
  $("forceMdp").textContent=niveaux[score][0];$("forceMdp").style.color=niveaux[score][1];
  Array.prototype.forEach.call($("jaugeMdp").children,function(b,i){b.style.background=i<score?niveaux[score][2]:"";});
}

/* Colonne de gauche des pages de connexion : composition pastel (cartes, sphères), sans photo. */
var ROUE='<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="M44 4h12l2 11a36 36 0 0 1 9 4l9-7 9 9-7 9a36 36 0 0 1 4 9l11 2v12l-11 2a36 36 0 0 1-4 9l7 9-9 9-9-7a36 36 0 0 1-9 4l-2 11H44l-2-11a36 36 0 0 1-9-4l-9 7-9-9 7-9a36 36 0 0 1-4-9L7 56V44l11-2a36 36 0 0 1 4-9l-7-9 9-9 9 7a36 36 0 0 1 9-4z"/><circle cx="50" cy="50" r="17" fill="#2A160A"/><circle cx="50" cy="50" r="9" fill="currentColor"/></svg>';
function construireHeros(){
  Array.prototype.forEach.call(document.querySelectorAll(".auth2-hero"),function(h){
    var deco=el("div",{"class":"ah-deco","aria-hidden":"true"});
    deco.innerHTML='<span class="ah-roue r1">'+ROUE+'</span><span class="ah-roue r2">'+ROUE+'</span><span class="ah-roue r3">'+ROUE+'</span><span class="ah-tuyau"></span><span class="ah-vapeur v1"></span><span class="ah-vapeur v2"></span><span class="ah-vapeur v3"></span>';
    h.appendChild(deco);
    var haut=el("div",{"class":"hero-haut"}),badge=el("a",{"class":"hero-badge",href:"#bienvenue","aria-label":"Retour à l'accueil"});
    badge.appendChild(el("img",{src:"logo.png",alt:""}));var nomBadge=el("span",{"class":"badge-nom"});nomBadge.appendChild(el("b",{},"Compte rendu spirituel"));nomBadge.appendChild(el("small",{},"Prière · Méditation · Évangélisation"));badge.appendChild(nomBadge);haut.appendChild(badge);
    var bous=el("span",{"class":"ah-boussole","aria-hidden":"true"});
    bous.innerHTML='<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#B87333" stroke="#6E3A1A" stroke-width="4"/><circle cx="50" cy="50" r="38" fill="#F4E6C4" stroke="#8A5A35" stroke-width="2"/><g stroke="#8A5A35" stroke-width="1.5"><path d="M50 14v8M50 78v8M14 50h8M78 50h8"/></g><g class="sp-aiguille"><path d="M50 18 L56 50 L50 54 L44 50Z" fill="#C0392B"/><path d="M50 82 L56 50 L50 46 L44 50Z" fill="#3A2410"/></g><circle cx="50" cy="50" r="4" fill="#B87333"/></svg>';
    haut.appendChild(bous);h.appendChild(haut);
    var bas=el("div",{"class":"hero-bas"});
    var t=el("h1",{"class":"hero-titre"});t.appendChild(document.createTextNode("Chaque jour, "));t.appendChild(el("em",{},"un pas de plus"));t.appendChild(document.createTextNode(" avec Dieu."));
    bas.appendChild(t);bas.appendChild(el("p",{"class":"hero-desc"},"Prière, méditation et évangélisation : notez votre journée en quelques gestes, en heures et minutes."));
    var cartes=el("div",{"class":"hero-cartes ah-instruments","aria-hidden":"true"});
    var b1=el("div",{"class":"sp-boitier"}),n1=el("span",{"class":"sp-nixie"});chiffres(n1,"01:25","nixie");b1.appendChild(n1);b1.appendChild(el("small",{},"Prière du jour"));
    var b2=el("div",{"class":"sp-boitier"}),n2=el("span",{"class":"sp-compteur"});chiffres(n2,"00:30","compteur");b2.appendChild(n2);b2.appendChild(el("small",{},"Méditation · RDQD"));
    cartes.appendChild(b1);cartes.appendChild(b2);bas.appendChild(cartes);
    bas.appendChild(el("p",{"class":"hero-verset"},"« Priez sans cesse. » 1 Thessaloniciens 5.17"));
    h.appendChild(bas);
  });
}
function seConnecter(){
  dire("msgConnexion","Connexion…");
  occuper($("btnConnexion"),C.connecter($("c-email").value.trim(),$("c-mdp").value)).then(function(){
    memoriserConnexion();$("c-mdp").value="";dire("msgConnexion","");location.hash="#choix";demarrerSession();
  },function(e){dire("msgConnexion",e.message,"err");});
}
function creerCompte(){
  var d={nom:$("i-nom").value.trim(),prenoms:$("i-prenoms").value.trim(),contact:$("i-contact").value.trim(),zone:$("i-zone").value.trim(),
    email:$("i-email").value.trim(),motDePasse:$("i-mdp").value};
  if(d.motDePasse.length<MIN_MDP){dire("msgInscription","Le mot de passe doit faire "+MIN_MDP+" caractères au moins.","err");$("i-mdp").focus();return;}
  dire("msgInscription","Création du compte…");
  occuper($("btnInscription"),C.inscrire(d)).then(function(r){
    $("i-mdp").value="";majForceMdp("");
    if(r.connecte){memoriserConnexion();dire("msgInscription","");location.hash="#choix";demarrerSession();return;}
    montrerFormConnexion("connexion");$("c-email").value=d.email;
    dire("msgConnexion","Compte créé. Ouvrez le lien envoyé à "+d.email+" pour confirmer votre adresse, puis connectez-vous.","ok");
  },function(e){dire("msgInscription",e.message,"err");});
}
function demanderLien(){
  dire("msgOubli","Envoi…");
  occuper($("btnOubli"),C.motDePasseOublie($("o-email").value.trim())).then(function(){
    dire("msgOubli","Si un compte existe pour cette adresse, un lien vient d'être envoyé. Pensez à regarder dans les courriers indésirables.","ok");
  },function(e){dire("msgOubli",e.message,"err");});
}
function enregistrerNouveauMdp(){
  var m=$("n-mdp").value;
  if(m.length<MIN_MDP){dire("msgMdp","Le mot de passe doit faire "+MIN_MDP+" caractères au moins.","err");return;}
  C.changerMotDePasse(m).then(function(){
    $("n-mdp").value="";lienRecuperation=false;location.hash="#jour";demarrerSession();
  },function(e){dire("msgMdp",e.message,"err");});
}

/* ---------- Vue : premiers pas ---------- */
function choixFaiseur(selectId,libreBlocId,libreId){
  var s=$(selectId);s.textContent="";
  s.appendChild(el("option",{value:""},"— Choisir —"));
  serveur.membres.forEach(function(m){if(m.id!==profil.id)s.appendChild(el("option",{value:m.id},nomComplet(m)+(m.role==="responsable"?" (dirigeant)":"")));});
  if(profil.faiseurId&&!serveur.membres.some(function(m){return m.id===profil.faiseurId;}))s.appendChild(el("option",{value:profil.faiseurId},(profil.faiseur||"Mon faiseur")+" (autre assemblée)"));
  s.appendChild(el("option",{value:"libre"},"Mon faiseur n'est pas encore inscrit"));
  s.value=profil.faiseurId||(profil.faiseur?"libre":"");
  $(libreId).value=profil.faiseurId?"":(profil.faiseur||"");
  $(libreBlocId).hidden=s.value!=="libre";
  s.onchange=function(){$(libreBlocId).hidden=s.value!=="libre";};
}
function lireChoixFaiseur(selectId,libreId){
  var v=$(selectId).value;
  if(v==="libre"){var t=$(libreId).value.trim();return t?{faiseur_id:null,faiseur_nom:t}:null;}
  return v?{faiseur_id:v,faiseur_nom:""}:null;
}
/* Choisir un faiseur d'une autre assemblée avec son code personnel. */
function choisirFaiseurParCode(champ,msgId,bouton,ensuite){
  var code=$(champ).value.trim().toUpperCase();
  if(code.length!==8){dire(msgId,"Le code de faiseur a 8 caractères.","err");$(champ).focus();return;}
  dire(msgId,"Vérification du code…");
  occuper($(bouton),C.faiseur.choisir(code).then(function(f){return chargerCompte().then(function(){return f;});})).then(function(f){
    $(champ).value="";dire(msgId,(f?nomComplet(f):"Votre faiseur")+" est maintenant votre faiseur de disciple.","ok");if(ensuite)ensuite();
  },function(e){dire(msgId,e.message,"err");});
}
var choixFaiseurAccueil="";
function afficherAccueil(etape){
  titres("Bienvenue","");
  var f=etape==="faiseur",id=etape==="identite";
  $("etapeIdentite").hidden=!id;
  if(id){
    $("kickerAccueil").textContent="Étape 1 sur 3 · Vos informations";
    $("titreAccueil").textContent="Complétez votre profil";
    $("texteAccueil").textContent="Votre compte Google est bien relié. Il reste votre contact et votre zone pour figurer sur vos comptes rendus.";
    var g=C.infosFournisseur();
    if(!$("g-nom").value)$("g-nom").value=profil.nom||g.nom||"";
    if(!$("g-prenoms").value)$("g-prenoms").value=profil.prenoms||g.prenoms||"";
    if(!$("g-contact").value)$("g-contact").value=profil.contact||"";
    if(!$("g-zone").value)$("g-zone").value=profil.zone||"";
    $("etapeAssemblee").hidden=true;$("etapeFaiseur").hidden=true;
    return;
  }
  $("kickerAccueil").textContent=f?"Étape 3 sur 3 · Accompagnement":"Étape 2 sur 3 · Assemblée";
  $("titreAccueil").textContent=f?"Votre faiseur de disciple":"Bienvenue, "+(profil.prenoms||"");
  $("texteAccueil").textContent=f
    ?"Vous êtes membre de « "+profil.assemblee+" ». Choisissez la personne qui vous accompagne : elle verra vos comptes rendus, comme le dirigeant de l'assemblée."
    :"Reliez votre compte à votre assemblée locale.";
  $("etapeAssemblee").hidden=f;$("etapeFaiseur").hidden=!f;
  if(f){choixFaiseurAccueil=profil.faiseurId||(profil.faiseur?"libre":"");$("f-libre").value=profil.faiseurId?"":(profil.faiseur||"");dessinerFaiseurs();}
}
/* Liste des membres de l'assemblée, à choisir d'un geste (rond coché). */
function dessinerFaiseurs(){
  var boite=$("listeFaiseurs");boite.textContent="";
  var gens=serveur.membres.filter(function(m){return m.id!==profil.id;});
  gens.concat([{id:"libre"}]).forEach(function(m){
    var libre=m.id==="libre",b=el("button",{type:"button","class":"mentor",role:"radio","aria-checked":String(choixFaiseurAccueil===m.id),"data-id":m.id});
    b.appendChild(el("span",{"class":"av "+(libre?"libre":couleurDe(nomComplet(m)))},libre?"+":initiales(m)));
    var t=el("span",{"class":"txt"});
    t.appendChild(el("span",{"class":"nom"},libre?"Mon faiseur n'est pas encore inscrit":nomComplet(m)));
    t.appendChild(el("span",{"class":"role"},libre?"Saisir son nom":(m.role==="responsable"?"Dirigeant de l'assemblée":"Membre de l'assemblée")));
    b.appendChild(t);b.appendChild(el("span",{"class":"radio","aria-hidden":"true"}));
    b.addEventListener("click",function(){choixFaiseurAccueil=m.id;dessinerFaiseurs();if(libre)$("f-libre").focus();});
    boite.appendChild(b);
  });
  $("f-libreBloc").hidden=choixFaiseurAccueil!=="libre";
}
function apresAssemblee(promesse,msgId){
  dire(msgId,"Un instant…");
  return promesse.then(function(){return chargerCompte();}).then(function(){dire(msgId,"");route();},function(e){dire(msgId,e.message,"err");});
}

/* ---------- Vue : profil ---------- */
function afficherProfil(){
  var deja=inscrit();
  titres(deja?"Mon profil":"Inscription",deja?nomComplet(profil):"");
  $("titreProfil").textContent=deja?"Mon profil":"Bienvenue";
  $("texteProfil").textContent=enLigne?"Votre faiseur de disciple et le dirigeant de l'assemblée voient ces informations."
    :(deja?"Ces informations figurent en tête de vos comptes rendus.":"Ces informations figurent en tête de vos comptes rendus. Elles restent sur cet appareil.");
  $("btnProfil").textContent=deja?"Enregistrer":"Commencer";
  /* Compte en ligne déjà rempli : les informations se modifient en ouvrant le formulaire. */
  var replie=enLigne&&deja&&!editionInfos;
  $("formProfil").hidden=replie;$("annulerInfos").hidden=!(enLigne&&deja);
  $("titreInfos").textContent=deja?"Modifier mes informations":"Mes informations";
  $("btnModifierInfos").hidden=!(enLigne&&deja)||editionInfos;
  PROFIL_LOCAL.forEach(function(c){$("p-"+c).value=(profil&&profil[c])||"";});
  Array.prototype.forEach.call(document.querySelectorAll("[data-local]"),function(e){e.hidden=enLigne;e.querySelector("input").required=!enLigne;});
  Array.prototype.forEach.call(document.querySelectorAll("[data-enligne]"),function(e){e.hidden=!enLigne;});
  $("carteRappel").hidden=!deja;
  dire("msgProfil","");afficherCarteMoi();
  if(!enLigne)return;
  var s=C.session();
  $("emailCompte").textContent="Connecté avec "+(s&&s.email||"");
  majEtatSynchro();
  $("faiseurActuel").textContent=profil.faiseur?"Actuellement : "+profil.faiseur+(profil.faiseurId?"":" (pas encore inscrit)"):"Aucun faiseur de disciple choisi.";
  var r=profil.role==="responsable";
  $("assembleeActuelle").textContent=profil.assembleeLiee?"« "+profil.assemblee+" »"+(r?" · vous en êtes le dirigeant":""):(profil.assemblee?"« "+profil.assemblee+" » (pas encore sur l'application)":"Aucune assemblée");
  $("blocCode").hidden=!(r&&profil.code);$("codeProfil").textContent=profil.code||"";
  $("quitterAssemblee").hidden=!profil.assembleeLiee;
  dire("msgAssemblee","");dire("msgCompte","");dire("msgFaiseurProfil","");
  $("carteFaiseur").hidden=false;choixFaiseur("pf-choix","pf-libreBloc","pf-libre");
  $("pf-code").value="";
  $("carteCodeFaiseur").hidden=false;
  C.faiseur.monCode().then(function(c){$("monCodeFaiseur").textContent=c||"…";dire("msgCodeFaiseur","");},function(e){$("monCodeFaiseur").textContent="—";dire("msgCodeFaiseur",e.message,"err");});
  if(!serveur.charge)chargerCompte().then(function(){if(vueActuelle==="profil")afficherProfil();},function(){});
}
function enregistrerProfil(){
  if(!enLigne){
    var p={};PROFIL_LOCAL.forEach(function(c){p[c]=$("p-"+c).value.trim();});
    for(var i=0;i<PROFIL_LOCAL.length;i++)if(!p[PROFIL_LOCAL[i]]){dire("msgProfil","Remplissez tous les champs.","err");$("p-"+PROFIL_LOCAL[i]).focus();return;}
    var premier=!inscrit();
    if(essayer("msgProfil",function(){ecrireLocal("reglages/profil",p);},"Profil enregistré")){profil=p;majIdentite();if(premier){location.hash="#jour";route();}}
    return;
  }
  var champs={nom:$("p-nom").value.trim(),prenoms:$("p-prenoms").value.trim(),contact:$("p-contact").value.trim(),zone:$("p-zone").value.trim()};
  if(!champs.nom||!champs.prenoms){dire("msgProfil","Le nom et les prénoms sont obligatoires.","err");return;}
  dire("msgProfil","Enregistrement…");
  occuper($("btnProfil"),C.majProfil(champs)).then(function(p){serveur.profil=p;construireProfil();majIdentite();editionInfos=false;afficherProfil();dire("msgPhoto","Informations enregistrées","ok");},
    function(e){dire("msgProfil",e.message,"err");});
}

/* ---------- Vue : ma journée ---------- */
function construireJour(){
  var boite=$("sectionsJour");boite.textContent="";CHAMPS=[];cacheRubriques=null;signatureRubriques=JSON.stringify(rubriques());
  SECTIONS_JOUR.forEach(function(sec){
    var cat=EDITABLES[sec.id],edition=cat&&sectionEnEdition===sec.id;
    var p=el("div",{"class":"panneau"+(edition?" edition":""),id:sec.id});
    var t=el("div",{"class":"panneau-titre"});t.appendChild(pastille(sec.icone,sec.couleur,true));t.appendChild(el("h2",{},sec.titre));
    if(sec.aide)t.appendChild(el("span",{"class":"aide"},sec.aide));
    if(cat){var g=el("button",{type:"button","class":"lien gerer","data-gerer":sec.id,"aria-pressed":String(!!edition)},edition?"Terminer":"Modifier");t.appendChild(g);}
    p.appendChild(t);
    lignesDe(sec).forEach(function(l){
      CHAMPS.push([l[0],l[4]]);
      var r=el("div",{"class":"rangee"+(l[7]?" ajoutee":"")});r.appendChild(pastille(l[2],l[3]));
      var lab=el("label",{"class":"libelle","for":"f-"+l[0]},l[1]);
      if(l[6])lab.appendChild(el("small",{},l[6]));
      r.appendChild(lab);
      if(l[4]==="b"){
        var i=el("label",{"class":"inter"});i.appendChild(el("input",{type:"checkbox",id:"f-"+l[0],"aria-label":l[1]}));i.appendChild(el("span"));r.appendChild(i);
      }else if(l[4]==="h"){
        r.appendChild(el("input",{type:"time","class":"heure",id:"f-"+l[0]}));
      }else{
        var pas=l[4]==="min"?5:1,b=el("div",{"class":"pas"});
        var moins=el("button",{type:"button","data-pas":String(-pas),"aria-label":"Moins "+pas+" pour "+l[1]});moins.appendChild(icone("minus"));
        var plus=el("button",{type:"button","data-pas":String(pas),"aria-label":"Plus "+pas+" pour "+l[1]});plus.appendChild(icone("plus"));
        var champ=l[4]==="min"
          ?el("input",{type:"text","class":"duree",id:"f-"+l[0],inputmode:"numeric",placeholder:"00:00",maxlength:"5",autocomplete:"off","aria-label":l[1]+" (heures : minutes)"})
          :el("input",{type:"number",id:"f-"+l[0],min:"0",step:"1",inputmode:"numeric",placeholder:"0"});
        b.appendChild(moins);b.appendChild(champ);b.appendChild(plus);
        if(l[4]==="min"){var ch=el("button",{type:"button","class":"chrono","data-chrono":l[0],"data-nom":l[1],"aria-label":"Chronométrer « "+l[1]+" »"});ch.appendChild(icone("chrono"));ch.appendChild(el("span",{"class":"chrono-t"},""));r.appendChild(ch);}
        r.appendChild(b);if(l[4]!=="min")r.appendChild(el("span",{"class":"unite"},l[5]));
      }
      if(edition){var x=el("button",{type:"button","class":"retirer","data-retirer":l[0],"data-section":sec.id,"aria-label":"Retirer la rubrique "+l[1]});x.appendChild(icone("trash"));r.appendChild(x);}
      p.appendChild(r);
    });
    if(edition){
      var aj=el("div",{"class":"ajout-rubrique"});
      aj.appendChild(el("input",{type:"text","class":"nom-rubrique",maxlength:"40",placeholder:"Nouvelle rubrique","aria-label":"Nom de la nouvelle rubrique"}));
      var se=el("select",{"aria-label":"Type de la rubrique"});Object.keys(TYPES_RUBRIQUE).forEach(function(k){se.appendChild(el("option",{value:k},TYPES_RUBRIQUE[k]));});aj.appendChild(se);
      var ba=el("button",{type:"button","class":"btn vert","data-ajouter":sec.id});ba.appendChild(icone("plus"));ba.appendChild(document.createTextNode("Ajouter"));aj.appendChild(ba);
      p.appendChild(aj);
      var masq=sec.lignes.filter(function(x){return rubriques().masquees.indexOf(x[0])>=0;});
      if(masq.length)p.appendChild(el("button",{type:"button","class":"lien","data-retablir":sec.id},"Rétablir les rubriques d'origine ("+masq.map(function(x){return x[1];}).join(", ")+")"));
    }
    boite.appendChild(p);
  });
}

/* ---------- Chronomètre : compte le temps passé à prier, puis l'ajoute à la rubrique ---------- */
var CLE_CHRONO="chrono",minuterieChrono=null;
function chronoEnCours(){var c=lire(CLE_CHRONO);return c&&c.champ&&c.debut?c:null;}
function dureeTexte(sec){sec=Math.max(0,Math.floor(sec));var h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return (h?h+":"+pad(m):pad(m))+":"+pad(s);}
function demarrerChrono(champ,nom){
  var c=chronoEnCours();
  if(c&&c.champ===champ&&c.jour===cleJour(jour)){arreterChrono();return;}
  if(c)arreterChrono(true);
  ecrireLocal(CLE_CHRONO,{champ:champ,nom:nom,jour:cleJour(jour),debut:Date.now()});
  dire("msgJour","Chronomètre lancé pour « "+nom+" ». Touchez de nouveau pour arrêter.","ok");
  majChrono();
}
function arreterChrono(silence){
  var c=chronoEnCours();if(!c)return;
  try{localStorage.removeItem(racine()+CLE_CHRONO);}catch(e){}
  var sec=(Date.now()-c.debut)/1000,mn=Math.round(sec/60);if(!mn&&sec>=30)mn=1;
  var msg;
  if(!mn)msg="Chronomètre arrêté : moins de 30 secondes, rien n'a été ajouté.";
  else{
    var i=$("f-"+c.champ);
    if(c.jour===cleJour(jour)&&i&&vueActuelle==="jour"){
      var av=versMinutes(i.value);i.value=enHhmm((isFinite(av)&&av?av:0)+mn);i.dispatchEvent(new Event("input",{bubbles:true}));enregistrerJour();
    }else{
      var d=lire("jours/"+c.jour)||{};d[c.champ]=n0(d[c.champ])+mn;d.maj=new Date().toISOString();ecrire("jours/"+c.jour,d);
      if(c.jour===cleJour(jour)&&vueActuelle==="jour")afficherJour();
    }
    msg="+"+enHhmm(mn)+" ajouté à « "+c.nom+" »"+(c.jour===cleJour(auj)?"":" ("+c.jour.split("-").reverse().join("/")+")")+".";
  }
  if(!silence){dire("msgJour",msg,mn?"ok":"");$("chronoTemps").textContent=msg;}
  majChrono();
}
function majChrono(){
  var c=chronoEnCours(),sec=c?(Date.now()-c.debut)/1000:0;
  Array.prototype.forEach.call(document.querySelectorAll("[data-chrono]"),function(b){
    var actif=!!c&&c.champ===b.getAttribute("data-chrono")&&c.jour===cleJour(jour);
    b.classList.toggle("actif",actif);b.closest(".rangee").classList.toggle("chronometre",actif);
    b.querySelector(".chrono-t").textContent=actif?dureeTexte(sec):"";
    b.setAttribute("aria-label",(actif?"Arrêter le chronomètre de « ":"Chronométrer « ")+b.getAttribute("data-nom")+" »");
    b.setAttribute("aria-pressed",String(actif));
  });
  var bd=$("chronoBandeau");bd.hidden=!c||document.body.classList.contains("auth");
  if(c){$("chronoNom").textContent="Prière en cours · "+c.nom;$("chronoTemps").textContent=dureeTexte(sec);}
  document.body.classList.toggle("avec-chrono",!!c);
  clearInterval(minuterieChrono);if(c)minuterieChrono=setInterval(majChrono,1000);
}
function reconstruireJour(){viderSaisie();construireJour();afficherJour();}
function gererRubriques(e){
  var b=e.target.closest("[data-gerer],[data-retirer],[data-ajouter],[data-retablir]");if(!b)return false;
  var r=rubriques();
  if(b.hasAttribute("data-gerer")){var id=b.getAttribute("data-gerer");sectionEnEdition=sectionEnEdition===id?"":id;reconstruireJour();var p=$(id);if(p)p.scrollIntoView({block:"nearest"});return true;}
  if(b.hasAttribute("data-retablir")){
    var sec=SECTIONS_JOUR.filter(function(s){return s.id===b.getAttribute("data-retablir");})[0];
    r.masquees=r.masquees.filter(function(m){return !sec.lignes.some(function(x){return x[0]===m;});});
    enregistrerRubriques(r);reconstruireJour();return true;
  }
  if(b.hasAttribute("data-ajouter")){
    var cat=EDITABLES[b.getAttribute("data-ajouter")],boite=b.closest(".ajout-rubrique"),nom=boite.querySelector("input").value.trim(),type=boite.querySelector("select").value;
    if(!nom){dire("msgJour","Donnez un nom à la nouvelle rubrique.","err");boite.querySelector("input").focus();return true;}
    r.ajoutees[cat].push({id:"x"+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36),nom:nom,type:TYPES_RUBRIQUE[type]?type:"min"});
    enregistrerRubriques(r);reconstruireJour();dire("msgJour","Rubrique « "+nom+" » ajoutée","ok");return true;
  }
  var idr=b.getAttribute("data-retirer"),catr=EDITABLES[b.getAttribute("data-section")],ajoutee=r.ajoutees[catr].some(function(a){return a.id===idr;});
  var lib=(b.closest(".rangee").querySelector(".libelle")||{}).firstChild;lib=lib?lib.textContent:"cette rubrique";
  confirmer("Retirer la rubrique","« "+lib+" » ne sera plus proposée dans votre journée. Ce qui a déjà été noté reste enregistré.","Retirer").then(function(ok){
    if(!ok)return;
    var r2=rubriques();
    if(ajoutee)r2.ajoutees[catr]=r2.ajoutees[catr].filter(function(a){return a.id!==idr;});else if(r2.masquees.indexOf(idr)<0)r2.masquees.push(idr);
    enregistrerRubriques(r2);reconstruireJour();
  });
  return true;
}
/* Durées saisies en hh:mm (« 1:20 », « 01:20 », « 1h20 ») ; un nombre seul compte en minutes (« 45 »). */
function versMinutes(v){
  v=String(v||"").trim();if(!v)return null;
  var m=/^(\d{1,2})\s*[:hH.]\s*(\d{0,2})$/.exec(v);if(m)return Number(m[1])*60+Number(m[2]||0);
  return /^\d+$/.test(v)?Number(v):NaN;
}
function enHhmm(min){min=Math.max(0,Math.round(n0(min)));return pad(Math.floor(min/60))+":"+pad(min%60);}
function lireForm(){
  var d={};
  CHAMPS.forEach(function(c){
    var i=$("f-"+c[0]);
    if(c[1]==="b"){if(i.checked)d[c[0]]=true;}
    else if(c[1]==="h"){if(i.value)d[c[0]]=i.value;}
    else if(c[1]==="min"){var mn=versMinutes(i.value);if(mn!==null&&isFinite(mn))d[c[0]]=mn;}
    else if(i.value!==""&&isFinite(Number(i.value))&&Number(i.value)>=0)d[c[0]]=Number(i.value);
  });
  return d;
}
function remplirForm(d){
  d=d||{};
  CHAMPS.forEach(function(c){
    var i=$("f-"+c[0]);
    if(c[1]==="b")i.checked=!!d[c[0]];
    else if(c[1]==="min")i.value=(d[c[0]]===undefined||d[c[0]]===null||d[c[0]]==="")?"":enHhmm(d[c[0]]);
    else i.value=(d[c[0]]===undefined||d[c[0]]===null)?"":d[c[0]];
  });
}
function majBarres(d){
  var e=etat(d);d=d||{};
  $("ePrier").textContent=e.prier?hm(e.priere):"à faire";
  $("eMediter").textContent=e.mediter?hm(d.rdqd):"à faire";
  $("ePrecher").textContent=e.precher?d.ev+" pers.":"à faire";
  $("jTotal").textContent=e.priere?hm(e.priere):"0 min";
  $("jEtapes").textContent=e.nb===3?"Journée complète":e.nb+" sur 3 · prière, méditation, évangélisation";
  var l=2*Math.PI*100;$("jArc").setAttribute("stroke-dashoffset",(l*(1-e.nb/3)).toFixed(1));
  $("heroJour").classList.toggle("complet",e.nb===3);
  $("tPrier").classList.toggle("fait",e.prier);$("tMediter").classList.toggle("fait",e.mediter);$("tPrecher").classList.toggle("fait",e.precher);
}
function dessinerBande(){
  var s=semaineDe(jour),b=$("bande");b.textContent="";
  s.jours.forEach(function(dt){
    var k=cleJour(dt),d=k===cleJour(jour)&&formSale?lireForm():donneesJour(dt);
    var btn=el("button",{type:"button","class":"jour-bande "+niveau(d)+(k===cleJour(auj)?" auj":""),"data-date":k,"aria-label":JOURS_L[dt.getDay()]+" "+dt.getDate()+" "+MOIS[dt.getMonth()]});
    if(k===cleJour(jour))btn.setAttribute("aria-current","date");
    btn.appendChild(el("small",{},JOURS[dt.getDay()]));btn.appendChild(el("b",{},String(dt.getDate())));btn.appendChild(el("i"));
    b.appendChild(btn);
  });
}
function majResume(){
  var a=jour.getFullYear(),m=jour.getMonth()+1,nb=new Date(a,m,0).getDate(),n=0;
  for(var j=1;j<=nb;j++)if(lire("jours/"+cleMois(a,m)+"-"+pad(j)))n++;
  $("eMois").textContent=n+" / "+nb+" jours remplis";
  $("eSemaine").textContent="Score "+Math.round(RP.bilanSemaine(semaineDe(jour).jours.map(donneesJour),lire("reglages/objectifs")).score*100)+" %";
  /* Jours de prière de suite (aujourd'hui compris s'il est déjà rempli). */
  var se=self.Liens.serie(function(d){var x=cleJour(d)===cleJour(jour)&&formSale?lireForm():donneesJour(d);return !!(x&&etat(x).prier);},auj);
  $("carteSerie").hidden=!se;
  $("eSerie").textContent=se===1?"1 jour de prière":se+" jours de prière de suite";
  $("barreMessages").hidden=!LI.actif();
  var s=suiviPermis();
  $("barreSuivi").hidden=!s;
  if(s){
    $("titreBarreSuivi").textContent=profil.role==="responsable"?"Mon assemblée":"Mes disciples";
    $("eSuivi").textContent=profil.disciples?profil.disciples+" disciple"+(profil.disciples>1?"s":""):"Voir les comptes rendus";
  }
}
function afficherJour(){
  cacheRubriques=null;if(JSON.stringify(rubriques())!==signatureRubriques)construireJour();
  var titre=(cleJour(jour)===cleJour(auj)?"Aujourd'hui":JOURS_L[jour.getDay()]);
  $("jLabel").textContent=titre;
  titres("Ma journée",JOURS_L[jour.getDay()]+" "+jour.getDate()+" "+MOIS[jour.getMonth()]);
  $("quiSuisJe").textContent=JOURS_L[jour.getDay()]+" "+jour.getDate()+" "+MOIS[jour.getMonth()]+" "+jour.getFullYear()+(inscrit()&&profil.assemblee?" · "+profil.assemblee:"");
  $("jAuj").hidden=cleJour(jour)===cleJour(auj);
  var d=donneesJour(jour);
  remplirForm(d);formSale=false;majBarres(d);dessinerBande();majResume();
  dire("msgJour",d?"Journée enregistrée":"Rien d'enregistré pour ce jour");
  majEtatSynchro();majImport();
}
/* Enregistre tout de suite si une saisie attend (avant de changer de jour ou de vue). */
function viderSaisie(){if(minuterieJour){clearTimeout(minuterieJour);minuterieJour=null;enregistrerJour();}}
function enregistrerJour(){
  clearTimeout(minuterieJour);minuterieJour=null;
  var k=cleJour(jour),d=lireForm(),ancien=donneesJour(jour)||{},affiches={};
  CHAMPS.forEach(function(c){affiches[c[0]]=1;});
  /* Rubriques retirées de l'affichage : ce qui avait été noté est conservé. */
  Object.keys(ancien).forEach(function(c){if(!affiches[c]&&c!=="maj"&&!(c in d))d[c]=ancien[c];});
  d.maj=new Date().toISOString();
  if(!essayer("msgJour",function(){ecrire("jours/"+k,d);}))return;
  formSale=false;
  signalerNatif(k,d);majBarres(d);majResume();dessinerBande();
  var t=new Date();dire("msgJour","Enregistré à "+pad(t.getHours())+":"+pad(t.getMinutes()),"ok");
}
function allerAuJour(d){viderSaisie();jour=new Date(d.getFullYear(),d.getMonth(),d.getDate(),12);}
function decalerJour(n){var d=new Date(jour);d.setDate(d.getDate()+n);allerAuJour(d);route();}

/* Saisies faites sans compte sur cet appareil : proposées une fois à la connexion. */
function saisiesSansCompte(){
  var l=[];
  try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^crs:(jours|semaines|mois)\//.test(k))l.push(k.slice(4));}}catch(e){}
  return l;
}
function majImport(){
  var l=enLigne&&C.session()&&!lire("reglages/importTraite")?saisiesSansCompte():[];
  $("carteImport").hidden=!l.length;
  if(l.length){var j=l.filter(function(k){return k.indexOf("jours/")===0;}).length;
    $("texteImport").textContent=j+" journée"+(j>1?"s ont été remplies":" a été remplie")+" sur cet appareil avant la connexion. Celles déjà présentes dans votre compte ne sont pas remplacées.";}
}
function importer(){
  var n=0;
  saisiesSansCompte().forEach(function(k){
    if(lire(k))return;
    try{var v=JSON.parse(localStorage.getItem("crs:"+k));if(v){ecrire(k,v);n++;}}catch(e){}
  });
  ecrireLocal("reglages/importTraite",{le:new Date().toISOString(),n:n});
  afficherJour();dire("msgJour",n+" saisie"+(n>1?"s":"")+" ajoutée"+(n>1?"s":"")+" à votre compte.","ok");
}
function ouvrirJour(e){
  var b=e.target.closest("[data-date]");if(!b)return;
  var p=b.getAttribute("data-date").split("-");
  allerAuJour(new Date(Number(p[0]),Number(p[1])-1,Number(p[2]),12));
  if(location.hash==="#jour")route();else location.hash="#jour";
}

/* ---------- Vue : ma semaine ---------- */
function anneau(id,score){var c=$(id),l=2*Math.PI*42;c.setAttribute("stroke-dasharray",l.toFixed(1));c.setAttribute("stroke-dashoffset",(l*(1-Math.min(1,score))).toFixed(1));}
var ICONES_OBJ=[["user","bleu"],["book","violet"],["sun","orange"],["group","vert"],["flame","rose"]];
function remplirBilan(boite,b){
  boite.textContent="";
  b.lignes.forEach(function(l,i){
    var r=el("div",{"class":"rangee objectif"});r.appendChild(pastille(ICONES_OBJ[i][0],ICONES_OBJ[i][1]));
    var lib=el("div",{"class":"libelle"},l.nom.replace(/ \(.*\)$/,""));
    var j=el("div",{"class":"jauge"}),barre=el("i",l.pct>=1?{"class":"ok"}:{});barre.style.width=Math.round(Math.min(1,l.pct)*100)+"%";j.appendChild(barre);lib.appendChild(j);
    r.appendChild(lib);
    var v=el("div",{"class":"valeur"},l.realise);v.appendChild(el("small",{}," / "+l.objectif));r.appendChild(v);
    boite.appendChild(r);
  });
}
function afficherSemaine(){
  var s=semaineDe(jour),moisRef=jour.getMonth();
  $("sLabel").textContent=libelleSemaine(s);
  titres("Ma semaine",libelleSemaine(s));
  var b=RP.bilanSemaine(s.jours.map(donneesJour),lire("reglages/objectifs"));majObjectifsPar();
  $("sScore").textContent=Math.round(b.score*100)+" %";$("sMessage").textContent=b.message;anneau("sAnneau",b.score);
  remplirBilan($("sBilan"),b);
  var minutes=s.jours.map(function(dt){return etat(donneesJour(dt)).priere||0;}),somme=minutes.reduce(function(x,y){return x+y;},0);
  $("sTotalPriere").textContent=somme?"Total "+hm(somme):"";
  courbe($("sCourbe"),minutes,s.jours.map(function(dt){return JOURS[dt.getDay()];}),s.jours.map(cleJour).indexOf(cleJour(auj)));
  var liste=$("listeSemaine");liste.textContent="";
  s.jours.forEach(function(dt){
    var d=donneesJour(dt),e=etat(d),k=cleJour(dt);
    var r=el("button",{type:"button","class":"rangee cliquable"+(dt.getMonth()!==moisRef?" hors":""),"data-date":k});
    var c=el("span",{"class":"pic "+(e.nb===3?"vert":e.nb?"orange":"ardoise")},String(dt.getDate()));c.style.fontWeight="700";c.style.fontSize=".9rem";r.appendChild(c);
    var lib=el("span",{"class":"libelle"},JOURS_L[dt.getDay()]+(k===cleJour(auj)?" · aujourd'hui":""));
    lib.appendChild(el("small",{},d?(e.priere?hm(e.priere)+" de prière":"Pas de prière notée")+(d.rdqd?" · RDQD":"")+(d.ev?" · "+d.ev+" EV":""):(dt.getMonth()!==moisRef?"Hors du mois":"Rien d'enregistré")));
    r.appendChild(lib);
    var pts=el("span",{"class":"points","aria-label":e.nb+" sur 3"});[e.prier,e.mediter,e.precher].forEach(function(x){pts.appendChild(el("i",x?{"class":"on"}:{}));});r.appendChild(pts);
    r.appendChild(icone("right"));
    liste.appendChild(r);
  });
  var notes=lire("semaines/"+cleJour(s.lundi))||{};
  $("s-parole").value=notes.parole||"";
  for(var k=0;k<3;k++)$("s-sujet"+k).value=(notes.sujets||[])[k]||"";
  dire("msgSemaine","");
}
/* Courbe lissée des minutes de prière, avec l'aire en dégradé et le jour courant mis en avant. */
function courbe(boite,valeurs,etiquettes,actif){
  var W=640,H=210,gx=34,haut=30,bas=36,n=valeurs.length,max=Math.max.apply(null,valeurs),plafond=Math.max(60,Math.ceil(max/30)*30);
  var X=function(i){return gx+i*(W-2*gx)/(n-1);},Y=function(v){return haut+(H-haut-bas)*(1-v/plafond);};
  var p=valeurs.map(function(v,i){return [X(i),Y(v)];}),d="M"+p[0][0]+" "+p[0][1];
  for(var i=0;i<n-1;i++){var a=p[i-1]||p[i],b=p[i],c=p[i+1],e=p[i+2]||c;
    var y1=Math.min(H-bas,b[1]+(c[1]-a[1])/6),y2=Math.min(H-bas,c[1]-(e[1]-b[1])/6);
    d+=" C"+(b[0]+(c[0]-a[0])/6).toFixed(1)+" "+y1.toFixed(1)+" "+(c[0]-(e[0]-b[0])/6).toFixed(1)+" "+y2.toFixed(1)+" "+c[0].toFixed(1)+" "+c[1].toFixed(1);}
  var plat=max===0,trait=plat?"#b8c2e0":"url(#deg)";
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Minutes de prière par jour">';
  p.forEach(function(q){s+='<line x1="'+q[0]+'" y1="'+haut+'" x2="'+q[0]+'" y2="'+(H-bas)+'" class="repere"/>';});
  if(!plat)s+='<path d="'+d+' L'+p[n-1][0]+' '+(H-bas)+' L'+p[0][0]+' '+(H-bas)+'Z" fill="url(#deg-aire)"/>';
  s+='<path d="'+d+'" fill="none" stroke="'+trait+'" stroke-width="5" stroke-linecap="round" class="trait"/>';
  p.forEach(function(q,i){
    var on=i===actif;
    if(on)s+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="15" fill="#5A4FCF" opacity=".15"/>';
    s+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="'+(on?8:5)+'" fill="'+(on?"#7C3AED":"#fff")+'" stroke="'+(on?"#fff":plat?"#b8c2e0":"#7C3AED")+'" stroke-width="3"/>';
    if(valeurs[i])s+='<text x="'+q[0]+'" y="'+(q[1]-15)+'" class="val'+(on?" on":"")+'">'+valeurs[i]+'</text>';
    s+='<text x="'+q[0]+'" y="'+(H-12)+'" class="jour'+(on?" on":"")+'">'+etiquettes[i]+'</text>';
  });
  boite.innerHTML=s+"</svg>";
}
/* Objectifs personnels : modifiables depuis « Ma semaine », enregistrés avec le compte. */
function remplirObjectifs(){
  var o=RP.objectifs(lire("reglages/objectifs"));
  $("o-priere").value=enHhmm(o.priereParJour);$("o-chap").value=o.chapitresParJour;$("o-rdqd").value=o.rdqdParSemaine;
  $("o-groupe").value=enHhmm(o.groupeParSemaine);$("o-jeune").value=o.jeuneParSemaine;
  var b=maBible();$("objBible").hidden=!(b.restants&&!b.termine);
  if(b.restants&&!b.termine)$("objBibleTexte").textContent="Pour finir la Bible le 31 décembre : "+b.parJour+" chapitre"+(b.parJour>1?"s":"")+" par jour ("+nombreFr(b.lus)+" / "+nombreFr(b.total)+" lus).";
}
/* Mon avancement dans la lecture de la Bible de l'année en cours. */
function maBible(){var an=auj.getFullYear();return RP.bibleAn(chapitresAn(function(k){return lire("jours/"+k);},an).reduce(function(x,y){return x+y;},0),an,auj);}
/* Qui a fixé mes objectifs : mon faiseur de disciple (ou le dirigeant), ou moi. */
function majObjectifsPar(){
  var o=lire("reglages/objectifs"),e=$("objectifsPar");
  e.hidden=!(o&&o.parNom);
  if(o&&o.parNom)e.textContent="Objectifs fixés par "+o.parNom+(o.le?" le "+dateLongue(new Date(o.le)):"")+". Vous pouvez les modifier.";
}
function enregistrerObjectifs(){
  var p=versMinutes($("o-priere").value),g=versMinutes($("o-groupe").value),c=Number($("o-chap").value),r=Number($("o-rdqd").value),j=Number($("o-jeune").value);
  if(!isFinite(p)||p===null||!isFinite(g)||g===null){dire("msgObjectifs","Écrivez les temps en heures:minutes, par exemple 01:00.","err");return;}
  if(!(c>=0)||!(r>=0&&r<=7)||!(j>=0&&j<=7)){dire("msgObjectifs","Vérifiez les nombres (RDQD et jeûne : de 0 à 7 jours).","err");return;}
  if(essayer("msgObjectifs",function(){ecrire("reglages/objectifs",{priereParJour:p,chapitresParJour:c,rdqdParSemaine:r,groupeParSemaine:g,jeuneParSemaine:j});},"Objectifs enregistrés")){
    $("formObjectifs").hidden=true;$("btnObjectifs").hidden=false;afficherSemaine();dire("msgObjectifs","Objectifs enregistrés","ok");}
}
function enregistrerSemaine(){
  var s=semaineDe(jour),notes={parole:$("s-parole").value.trim(),sujets:[0,1,2].map(function(k){return $("s-sujet"+k).value.trim();})},
      ancien=lire("semaines/"+cleJour(s.lundi));
  if(!ancien&&!notes.parole&&!notes.sujets.join(""))return true;
  return essayer("msgSemaine",function(){ecrire("semaines/"+cleJour(s.lundi),notes);},"Semaine enregistrée");
}

/* ---------- Vue : mon mois ---------- */
var donsCourants=[];
function infosMoisDe(lireCle,a,m,defaut){
  var inf=lireCle("mois/"+cleMois(a,m))||{};
  inf=JSON.parse(JSON.stringify(inf));
  if(!inf.dons)inf.dons=defaut?(lire("reglages/dons")||DONS_DEFAUT).map(function(x){return {nom:x.nom,pct:x.pct===undefined?null:x.pct,montant:null};}):[];
  return inf;
}
function infosMois(a,m){return infosMoisDe(lire,a,m,true);}
function donsCalcules(inf){
  return (inf.dons||[]).filter(function(x){return x&&x.nom&&String(x.nom).trim();}).slice(0,XL.NB_DONS).map(function(x){return XL.calculerDon(x,inf.revenu);});
}
function tuile(boite,ic,coul,val,lib){var t=el("div",{"class":"tuile"});t.appendChild(pastille(ic,coul,true));var d=el("div");d.appendChild(el("b",{},val));d.appendChild(el("span",{},lib));t.appendChild(d);boite.appendChild(t);}
function afficherMois(){
  var a=vueM.a,m=vueM.m,nb=new Date(a,m,0).getDate(),donnees=[];
  $("mLabel").textContent=maj(MOIS[m-1])+" "+a;
  titres("Mon mois",maj(MOIS[m-1])+" "+a);
  var cal=$("calMois");cal.textContent="";
  (self.I18N&&I18N.langue!=="fr"?[1,2,3,4,5,6,0].map(function(i){return JOURS[i];}):["L","M","M","J","V","S","D"]).forEach(function(x){cal.appendChild(el("span",{"class":"jsem"},x));});
  var decal=(new Date(a,m-1,1).getDay()+6)%7;
  for(var v=0;v<decal;v++)cal.appendChild(el("span",{"class":"case-cal vide-cal"}));
  for(var j=1;j<=nb;j++){
    var dt=new Date(a,m-1,j,12),k=cleJour(dt),d=donneesJour(dt);donnees.push(d);
    var c=el("button",{type:"button","class":"case-cal "+niveau(d)+(k===cleJour(auj)?" auj":""),"data-date":k,"aria-label":j+" "+MOIS[m-1]});
    c.appendChild(el("span",{},String(j)));c.appendChild(el("i"));cal.appendChild(c);
  }
  var bo=$("mBarres"),mins=donnees.map(function(d){return etat(d).priere||0;}),mx=Math.max(60,Math.max.apply(null,mins));bo.textContent="";
  mins.forEach(function(v,i){
    var k=cleMois(a,m)+"-"+pad(i+1),c=el("button",{type:"button","class":"barre"+(k===cleJour(auj)?" auj":""),"data-date":k,title:(i+1)+" "+MOIS[m-1]+" : "+(v?hm(v):"rien")});
    var f=el("i");f.style.height=(v?Math.max(6,v/mx*100):0)+"%";c.appendChild(f);
    c.appendChild(el("span",{},i===0||(i+1)%5===0?String(i+1):""));bo.appendChild(c);
  });
  var T=RP.totaux(donnees),tu=$("tuiles");tu.textContent="";
  tuile(tu,"calendar","vert",T.remplis+" / "+nb,"jours remplis");
  tuile(tu,"user","bleu",hm(T.seul,1),"prière seul · "+Math.round(T.seul/nb)+" min/jour");
  tuile(tu,"group","orange",hm(T.pg,1),"prière en groupe");
  tuile(tu,"sun","bleu",String(T.nRdqd),"RDQD · "+(T.nRdqd?Math.round(T.rdqd/T.nRdqd):0)+" min en moyenne");
  tuile(tu,"megaphone","rose",String(T.ev),"personnes évangélisées");
  tuile(tu,"book","violet",String(T.chapitres),"chapitres lus");
  tuile(tu,"flame","rose",T.jc+" JC · "+T.jp+" JP","jours de jeûne");
  var inf=infosMois(a,m);
  $("m-revenu").value=inf.revenu===undefined||inf.revenu===null?"":inf.revenu;
  $("m-ames").value=inf.ames===undefined||inf.ames===null?"":inf.ames;
  for(var i=0;i<4;i++)$("l-"+i).value=(inf.livres||[])[i]||"";
  for(var k2=0;k2<5;k2++)$("b-"+k2).value=(inf.besoins||[])[k2]||"";
  donsCourants=inf.dons.map(function(x){return {nom:x.nom||"",pct:x.pct===undefined?null:x.pct,montant:x.montant===undefined?null:x.montant};});
  dessinerDons();dire("msgInfos","");dire("msgXl","");
  $("texteSauvegarde").textContent=enLigne&&C.session()?"Vos saisies sont enregistrées dans votre compte. Vous pouvez aussi en garder une copie dans un fichier.":"Vos saisies restent sur cet appareil. Gardez une copie de temps en temps, et avant de changer de téléphone.";
}
function listeChamps(boiteId,prefixe,n,type,etiquette){
  for(var i=0;i<n;i++){
    var lab=el("label",{"class":"champ"});lab.appendChild(el("span",{"class":"aide"},etiquette+" "+(i+1)));
    var e=el(type,type==="input"?{type:"text",id:prefixe+i}:{id:prefixe+i,rows:"2"});if(type==="textarea")e.style.minHeight="64px";
    lab.appendChild(e);$(boiteId).appendChild(lab);
  }
}
function valeur(v){return v===null||v===undefined?"":String(v);}
function revenuSaisi(){return $("m-revenu").value===""?null:Number($("m-revenu").value);}
/* Liste des rubriques de dons : chaque ligne garde ce que la personne a saisi (pourcentage ou montant). */
function dessinerDons(){
  var boite=$("dons");boite.textContent="";
  donsCourants.forEach(function(don,i){
    var ligne=el("div",{"class":"don"});
    var nom=el("input",{type:"text","aria-label":"Nom de la rubrique "+(i+1),id:"d-nom"+i,maxlength:"24"});nom.value=don.nom;
    var p=el("input",{type:"number",min:"0",step:"0.01",inputmode:"decimal","aria-label":"Pourcentage "+(don.nom||i+1),id:"d-pct"+i});
    var mt=el("input",{type:"number",min:"0",step:"1",inputmode:"numeric","aria-label":"Montant "+(don.nom||i+1),id:"d-montant"+i});
    var x=el("button",{type:"button","aria-label":"Retirer la rubrique "+(don.nom||i+1)});x.appendChild(icone("trash"));
    nom.addEventListener("input",function(){don.nom=nom.value;});
    p.addEventListener("input",function(){don.pct=p.value===""?null:Number(p.value);don.montant=null;majDons(i,"pct");});
    mt.addEventListener("input",function(){don.montant=mt.value===""?null:Number(mt.value);don.pct=null;majDons(i,"montant");});
    x.addEventListener("click",function(){donsCourants.splice(i,1);dessinerDons();});
    [nom,p,mt,x].forEach(function(e){ligne.appendChild(e);});boite.appendChild(ligne);
  });
  $("ajouterDon").disabled=donsCourants.length>=XL.NB_DONS;
  dire("msgDons",donsCourants.length>=XL.NB_DONS?XL.NB_DONS+" rubriques au maximum":"");
  majDons(-1);
}
function majDons(indexSaisi,champSaisi){
  var r=revenuSaisi(),tp=0,tm=0;
  donsCourants.forEach(function(don,i){
    var c=XL.calculerDon(don,r);
    if(!(i===indexSaisi&&champSaisi==="pct"))$("d-pct"+i).value=valeur(c.pct);
    if(!(i===indexSaisi&&champSaisi==="montant"))$("d-montant"+i).value=valeur(c.montant);
    tp+=n0(c.pct);tm+=n0(c.montant);
  });
  $("donsPct").textContent=(Math.round(tp*100)/100).toLocaleString("fr-FR")+" %";
  $("donsMontant").textContent=Math.round(tm).toLocaleString("fr-FR")+" F";
}
function lireInfos(){
  var inf={livres:[],besoins:[],dons:donsCourants.filter(function(x){return x.nom&&x.nom.trim();}).map(function(x){return {nom:x.nom.trim(),pct:x.pct,montant:x.montant};})};
  if($("m-revenu").value!=="")inf.revenu=Number($("m-revenu").value);
  if($("m-ames").value!=="")inf.ames=Number($("m-ames").value);
  for(var i=0;i<4;i++)inf.livres.push($("l-"+i).value.trim());
  for(var j=0;j<5;j++)inf.besoins.push($("b-"+j).value.trim());
  return inf;
}
function enregistrerInfos(){
  var inf=lireInfos();
  return essayer("msgInfos",function(){
    ecrire("mois/"+cleMois(vueM.a,vueM.m),inf);
    /* Les rubriques et leurs pourcentages servent de point de départ pour les mois suivants. */
    ecrire("reglages/dons",inf.dons.map(function(x){return {nom:x.nom,pct:x.pct};}));
  },"Infos du mois enregistrées");
}

/* ---------- Vue : synthèse (jour, semaine, mois, année) ---------- */
var synth={periode:"semaine",ref:new Date(auj)};
var REPARTITION=[["faiseur","Pour mon faiseur","#5A4FCF"],["moi","Pour moi","#12A89A"],["autre","Pour les autres","#6FD3C9"],
  ["pg","Prière en groupe","#F2546A"],["rdqd","RDQD","#FFC21A"],["lecture","Lecture biblique","#2FB866"],["lc","Lecture chrétienne","#F29A2E"]];
function joursEntre(d1,d2){var l=[],d=new Date(d1.getFullYear(),d1.getMonth(),d1.getDate(),12);while(cleJour(d)<=cleJour(d2)){l.push(new Date(d));d.setDate(d.getDate()+1);}return l;}
/* La période affichée contient la date de référence synth.ref (aujourd'hui au départ ; ‹ › la déplacent). */
function periodeSynthese(){
  var p=synth.periode,r=synth.ref,a=r.getFullYear(),m=r.getMonth(),s=semaineDe(r);
  var jourU=function(d){return {lib:JOURS[d.getDay()],jours:[d],actif:cleJour(d)===cleJour(r)};};
  if(p==="jour")return {jours:[r],unites:s.jours.map(jourU),titre:JOURS_L[r.getDay()]+" "+r.getDate()+" "+MOIS[m]+" "+a,debut:r};
  if(p==="semaine")return {jours:s.jours,unites:s.jours.map(jourU),titre:libelleSemaine(s),debut:s.jours[0]};
  if(p==="mois"){var jm=joursEntre(new Date(a,m,1),new Date(a,m+1,0));
    return {jours:jm,unites:jm.map(function(d){return {lib:String(d.getDate()),jours:[d],actif:cleJour(d)===cleJour(r)};}),titre:maj(MOIS[m])+" "+a,debut:jm[0]};}
  var ja=joursEntre(new Date(a,0,1),new Date(a,11,31));
  return {jours:ja,unites:MOIS_C.map(function(lib,i){return {lib:maj(lib).replace(".",""),jours:ja.filter(function(d){return d.getMonth()===i;}),actif:i===m};}),titre:"Année "+a,debut:ja[0]};
}
/* Déplace la période affichée d'un cran (jour, semaine, mois ou année) ; jamais après la période en cours. */
function decalerSynthese(n){
  var r=new Date(synth.ref),p=synth.periode;
  if(p==="jour")r.setDate(r.getDate()+n);
  else if(p==="semaine")r.setDate(r.getDate()+7*n);
  else if(p==="mois"){r.setDate(1);r.setMonth(r.getMonth()+n);}
  else{r.setDate(1);r.setFullYear(r.getFullYear()+n);}
  synth.ref=r>auj?new Date(auj):r;
  afficherSynthese();
}
function synthesePresente(){var a=synth.ref,b=auj,p=synth.periode;
  return p==="jour"?cleJour(a)===cleJour(b):p==="semaine"?cleJour(semaineDe(a).lundi)===cleJour(semaineDe(b).lundi):p==="mois"?a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth():a.getFullYear()===b.getFullYear();}

/* ---------- Lecture de la Bible en un an ---------- */
/* Chapitres lus chaque jour de l'année, d'après les journées enregistrées (lireJour(clé du jour) → saisie). */
function chapitresAn(lireJour,annee){
  return joursEntre(new Date(annee,0,1),new Date(annee,11,31)).map(function(d){var x=lireJour(cleJour(d));return x?Math.max(0,n0(x.chapitres)):0;});
}
function nombreFr(v,dec){return (Math.round(v*Math.pow(10,dec||0))/Math.pow(10,dec||0)).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g," ");}
function dateLongue(d){return d.getDate()+" "+MOIS[d.getMonth()]+" "+d.getFullYear();}
/* Message et chiffres clés pour l'avancement b (RP.bibleAn). */
function messageBible(b,annee){
  if(b.termine)return "Bible lue en entier en "+annee+" ! Gloire à Dieu.";
  if(!b.restants)return "Année terminée : il manquait "+nombreFr(b.reste)+" chapitres pour finir la Bible.";
  if(!b.lus)return "Pour lire toute la Bible d'ici le 31 décembre : "+b.parJour+" chapitres par jour, à partir d'aujourd'hui.";
  return (b.enRetard?"En retard sur le rythme d'un an : ":"Dans les temps : ")+"lis "+b.parJour+" chapitre"+(b.parJour>1?"s":"")+" par jour, aujourd'hui compris, pour finir le 31 décembre.";
}
function courbeBible(boite,jours,b,annee){
  var W=640,H=200,gx=34,haut=18,bas=30,n=jours.length,max=Math.max(b.total,b.lus);
  var X=function(i){return gx+i*(W-2*gx)/(n-1);},Y=function(v){return haut+(H-haut-bas)*(1-v/max);};
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Chapitres lus depuis le 1er janvier">';
  [0,.25,.5,.75,1].forEach(function(f){var y=Y(max*f);s+='<line x1="'+gx+'" y1="'+y+'" x2="'+(W-gx)+'" y2="'+y+'" class="repere"/>';});
  s+='<line x1="'+X(0)+'" y1="'+Y(0)+'" x2="'+X(n-1)+'" y2="'+Y(b.total)+'" stroke="#B8C2E0" stroke-width="3" stroke-dasharray="7 6"/>';
  var fin=b.restants?n-b.restants:n-1,c=0,pts=[];
  for(var i=0;i<=fin;i++){c+=jours[i];pts.push(X(i).toFixed(1)+","+Y(c).toFixed(1));}
  if(pts.length>1)s+='<polygon points="'+X(0)+","+Y(0)+" "+pts.join(" ")+" "+X(fin).toFixed(1)+","+Y(0)+'" fill="#7C3AED" opacity=".12"/>';
  s+='<polyline points="'+pts.join(" ")+'" fill="none" stroke="#7C3AED" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>';
  if(b.restants&&!b.termine)s+='<line x1="'+X(fin)+'" y1="'+Y(c)+'" x2="'+X(n-1)+'" y2="'+Y(b.total)+'" stroke="#F2546A" stroke-width="2.5" stroke-dasharray="3 5" stroke-linecap="round"/>';
  s+='<circle cx="'+X(fin)+'" cy="'+Y(c)+'" r="6" fill="#7C3AED" stroke="#fff" stroke-width="2.5"/>';
  s+='<text x="'+X(n-1)+'" y="'+(Y(b.total)-6)+'" class="val" style="text-anchor:end">'+nombreFr(b.total)+'</text>';
  MOIS_C.forEach(function(lib,m){var i=Math.round((new Date(annee,m,1,12)-new Date(annee,0,1,12))/864e5);if(m%2===0)s+='<text x="'+X(i)+'" y="'+(H-8)+'" class="jour">'+maj(lib).replace(".","")+'</text>';});
  boite.innerHTML=s+"</svg>";
}
function afficherBibleAn(){
  var annee=synth.ref.getFullYear(),jours=chapitresAn(function(k){return lire("jours/"+k);},annee),lus=jours.reduce(function(x,y){return x+y;},0);
  var b=RP.bibleAn(lus,annee,auj);
  $("syBibleTitre").textContent="La Bible en un an · "+annee;
  $("syBibleLus").textContent=nombreFr(b.lus);$("syBibleSur").textContent="/ "+nombreFr(b.total)+" chapitres";
  $("syBiblePct").textContent=nombreFr(b.pct*100,b.pct<.1?1:0)+" %";
  $("syBibleBarre").style.width=(b.pct*100).toFixed(1)+"%";$("syBibleBarre").className=b.termine?"ok":b.enRetard?"retard":"";
  var id=$("syBibleIdeal");id.hidden=!b.restants;id.style.left=Math.min(100,b.ideal/b.total*100).toFixed(1)+"%";
  var tu=$("syBibleTuiles");tu.textContent="";
  if(b.restants&&!b.termine){
    tuile(tu,"target","rose",String(b.parJour),"chapitres par jour à lire");
    tuile(tu,"book","violet",nombreFr(b.reste),"chapitres restants");
    tuile(tu,"calendar","bleu",String(b.restants),"jour"+(b.restants>1?"s":"")+" jusqu'au 31 décembre");
    tuile(tu,"trend","vert",nombreFr(b.rythme,1),"chapitres par jour en moyenne");
  }else{
    tuile(tu,"book","violet",nombreFr(b.lus),"chapitres lus en "+annee);
    tuile(tu,"trend","vert",nombreFr(b.rythme,1),"chapitres par jour en moyenne");
  }
  $("syBibleMessage").textContent=messageBible(b,annee);
  /* Fin prévue au rythme actuel : seulement si elle reste proche (avant la fin de l'année suivante). */
  var fp=$("syBibleFin");fp.hidden=!(b.restants&&!b.termine&&b.finPrevue&&b.finPrevue.getFullYear()<=annee+1);
  if(!fp.hidden)fp.textContent="Au rythme actuel, tu finirais le "+dateLongue(b.finPrevue)+".";
  /* Fin d'année : le rythme pour l'an prochain, beaucoup plus doux. */
  var su=$("syBibleSuite");su.hidden=!(annee===auj.getFullYear()&&auj.getMonth()>=10&&!b.termine);
  if(!su.hidden)su.textContent="À partir du 1er janvier "+(annee+1)+", "+b.parJourAn+" chapitres par jour suffiront pour lire toute la Bible dans l'année.";
  courbeBible($("syBibleCourbe"),jours,b,annee);
}
function donut(boite,parts,total){
  var R=74,C=2*Math.PI*R,somme=parts.reduce(function(x,p){return x+p.v;},0),vis=parts.filter(function(p){return p.v>0;}),off=0;
  var s='<svg viewBox="0 0 200 200" role="img" aria-label="Répartition du temps : '+total+' au total"><circle cx="100" cy="100" r="'+R+'" fill="none" stroke="#e4ecf9" stroke-width="18"/>';
  vis.forEach(function(p){
    var L=C*p.v/somme,g=vis.length>1?3:0;
    s+='<circle cx="100" cy="100" r="'+R+'" fill="none" stroke="'+p.c+'" stroke-width="18" stroke-dasharray="'+Math.max(.5,L-g).toFixed(2)+' '+C.toFixed(2)+'" stroke-dashoffset="'+(-off).toFixed(2)+'" transform="rotate(-90 100 100)"/>';
    off+=L;
  });
  s+='<text x="100" y="100" class="sy-total">'+total+'</text><text x="100" y="124" class="sy-sous">temps total</text></svg>';
  boite.innerHTML=s;
}
function jauge(titre,pct,detail,couleur){
  var v=Math.round(Math.max(0,Math.min(1,pct))*100),d=el("div",{"class":"sy-jauge"});
  d.innerHTML='<svg viewBox="0 0 120 70" aria-hidden="true"><path d="M12 62 A48 48 0 0 1 108 62" pathLength="100" class="fond"/><path d="M12 62 A48 48 0 0 1 108 62" pathLength="100" stroke="'+couleur+'" stroke-dasharray="'+v+' 100" class="val"/></svg>';
  d.appendChild(el("b",{},v+" %"));d.appendChild(el("span",{"class":"titre"},titre));d.appendChild(el("small",{},detail));
  return d;
}
/* Courbes lissées (une ou plusieurs séries), aire sous la première si demandé, points marqués quand il y en a peu. */
function graphe(boite,series,etiquettes,actif,aire){
  var W=640,H=220,gx=26,haut=24,bas=34,n=etiquettes.length,max=0;
  series.forEach(function(se){se.valeurs.forEach(function(v){if(v>max)max=v;});});
  var plafond=Math.max(60,Math.ceil(max/30)*30),pas=Math.max(1,Math.ceil(n/10));
  var X=function(i){return n===1?W/2:gx+i*(W-2*gx)/(n-1);},Y=function(v){return haut+(H-haut-bas)*(1-v/plafond);};
  var chemin=function(p){var d="M"+p[0][0].toFixed(1)+" "+p[0][1].toFixed(1);
    for(var i=0;i<p.length-1;i++){var a=p[i-1]||p[i],b=p[i],c=p[i+1],e=p[i+2]||c;
      d+=" C"+(b[0]+(c[0]-a[0])/6).toFixed(1)+" "+Math.min(H-bas,b[1]+(c[1]-a[1])/6).toFixed(1)+" "+(c[0]-(e[0]-b[0])/6).toFixed(1)+" "+Math.min(H-bas,c[1]-(e[1]-b[1])/6).toFixed(1)+" "+c[0].toFixed(1)+" "+c[1].toFixed(1);}
    return d;};
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Évolution sur la période">';
  for(var g=0;g<=3;g++){var y=haut+(H-haut-bas)*g/3;s+='<line x1="'+gx+'" y1="'+y+'" x2="'+(W-gx)+'" y2="'+y+'" class="repere"/>';}
  series.forEach(function(se,k){
    var p=se.valeurs.map(function(v,i){return [X(i),Y(v)];});
    if(aire&&k===0&&max>0)s+='<path d="'+chemin(p)+' L'+p[n-1][0]+' '+(H-bas)+' L'+p[0][0]+' '+(H-bas)+'Z" fill="'+se.couleur+'" opacity=".16"/>';
    s+='<path d="'+chemin(p)+'" fill="none" stroke="'+se.couleur+'" stroke-width="4" stroke-linecap="round"/>';
    if(n<=16)p.forEach(function(q,i){if(!se.valeurs[i]&&i!==actif)return;
      s+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="8" fill="#fff" stroke="'+se.couleur+'" stroke-width="2.5"/><circle cx="'+q[0]+'" cy="'+q[1]+'" r="3.5" fill="'+se.couleur+'"/>';});
  });
  etiquettes.forEach(function(t,i){if(i%pas&&i!==n-1)return;s+='<text x="'+X(i)+'" y="'+(H-10)+'" class="jour'+(i===actif?" on":"")+'">'+t+'</text>';});
  boite.innerHTML=s+"</svg>";
}
function afficherSynthese(){
  var P=periodeSynthese(),donnees=P.jours.map(donneesJour),T=RP.totaux(donnees);
  var ecoules=P.jours.filter(function(d){return cleJour(d)<=cleJour(auj);}),nb=Math.max(1,ecoules.length);
  $("syLabel").textContent=P.titre;titres("Synthèse",P.titre);
  var present=synthesePresente();$("sySuiv").disabled=present;$("syAuj").hidden=present;
  afficherBibleAn();
  Array.prototype.forEach.call($("syPeriode").querySelectorAll("button"),function(b){b.setAttribute("aria-selected",String(b.getAttribute("data-periode")===synth.periode));});
  var parts=REPARTITION.map(function(r){return {v:n0(T[r[0]]),lib:r[1],c:r[2]};});
  var ajPriere=donnees.reduce(function(x,d){return x+minutesAjoutees(d,"prier");},0),ajAutres=donnees.reduce(function(x,d){return x+minutesAjoutees(d,"mediter")+minutesAjoutees(d,"autres");},0);
  if(ajPriere+ajAutres>0)parts.push({v:ajPriere+ajAutres,lib:"Rubriques ajoutées",c:"#9B93E8"});
  var somme=parts.reduce(function(x,p){return x+p.v;},0);
  donut($("syDonut"),parts,hm(somme));
  $("syPriere").textContent=hm(T.seul+T.pg+ajPriere);$("syRdqd").textContent=String(T.nRdqd);$("syEv").textContent=String(T.ev);$("syChap").textContent=String(T.chapitres);
  var lg=$("syLegende");lg.textContent="";
  parts.forEach(function(p){var r=el("div",{"class":"sy-cle"}),c=el("i");c.style.background=p.c;r.appendChild(c);
    r.appendChild(el("span",{},p.lib));r.appendChild(el("b",{},somme?Math.round(p.v/somme*100)+" %":"0 %"));lg.appendChild(r);});
  var complets=ecoules.filter(function(d){return etat(donneesJour(d)).nb===3;}).length,remplis=ecoules.filter(function(d){return !!donneesJour(d);}).length;
  var jg=$("syJauges");jg.textContent="";
  jg.appendChild(jauge("Journées complètes",complets/nb,complets+" sur "+ecoules.length+" jour"+(ecoules.length>1?"s":""),"#5A4FCF"));
  jg.appendChild(jauge("Rencontre avec Dieu",T.nRdqd/nb,T.nRdqd+" jour"+(T.nRdqd>1?"s":"")+" de RDQD","#FFC21A"));
  jg.appendChild(jauge("Jours remplis",remplis/nb,remplis+" sur "+ecoules.length,"#12A89A"));
  var U=P.unites.map(function(u){var t=RP.totaux(u.jours.map(donneesJour));return {lib:u.lib,actif:u.actif,seul:t.seul,pg:t.pg,rdqd:t.rdqd,medit:t.rdqd+t.lecture+t.lc};});
  var actif=-1;U.forEach(function(u,i){if(u.actif)actif=i;});
  var pas=Math.max(1,Math.ceil(U.length/10)),mx=Math.max(30,Math.max.apply(null,U.map(function(u){return u.seul+u.pg;})));
  var pi=$("syPiles");pi.textContent="";
  U.forEach(function(u,i){var c=el("div",{"class":"sy-pile"+(u.actif?" actif":""),title:u.lib+" : "+hm(u.seul+u.pg)}),b=el("div",{"class":"sy-pile-barre"});
    var h=el("i",{"class":"g"}),l=el("i",{"class":"s"});h.style.height=(u.pg/mx*100)+"%";l.style.height=(u.seul/mx*100)+"%";b.appendChild(h);b.appendChild(l);c.appendChild(b);
    c.appendChild(el("span",{},i%pas&&i!==U.length-1?"":u.lib));pi.appendChild(c);});
  var tot=U.reduce(function(x,u){return x+u.seul+u.pg;},0);$("syTotal").textContent=tot?"Total "+hm(tot):"";
  graphe($("syAire"),[{valeurs:U.map(function(u){return u.seul+u.pg;}),couleur:"#5A4FCF"}],U.map(function(u){return u.lib;}),actif,true);
  graphe($("syLignes"),[{valeurs:U.map(function(u){return u.seul+u.pg;}),couleur:"#5A4FCF"},{valeurs:U.map(function(u){return u.medit;}),couleur:"#12A89A"}],U.map(function(u){return u.lib;}),actif,false);
  var gr=$("syGroupes"),mg=Math.max(30,Math.max.apply(null,U.map(function(u){return Math.max(u.seul,u.pg,u.rdqd);})));gr.textContent="";
  U.forEach(function(u,i){var c=el("div",{"class":"sy-groupe"+(u.actif?" actif":"")}),b=el("div",{"class":"sy-groupe-barres"});
    [["seul","#5A4FCF"],["pg","#F2546A"],["rdqd","#FFC21A"]].forEach(function(x){var t=el("i");t.style.height=(u[x[0]]/mg*100)+"%";t.style.background=x[1];b.appendChild(t);});
    c.appendChild(b);c.appendChild(el("span",{},i%pas&&i!==U.length-1?"":u.lib));gr.appendChild(c);});
}

/* ---------- Vue : suivi des disciples et de l'assemblée ---------- */
var suivi={jour:new Date(auj),filtre:null,periode:"semaine",personnes:[],saisies:{},chapitres:{},charge:null};
function personnesSuivies(){
  var moi=profil.id;
  return suivi.personnes.filter(function(p){
    if(p.id===moi)return false;
    return suivi.filtre==="assemblee"&&profil.role==="responsable"?p.assemblee_id&&p.assemblee_id===(serveur.profil&&serveur.profil.assemblee_id):p.faiseur_id===moi;
  });
}
function profilPdf(p){
  var f=null,l=(suivi.liens||{})[p.id]||{},mienne=serveur.profil&&serveur.profil.assemblee_id;
  suivi.personnes.concat(serveur.membres).forEach(function(m){if(m.id===p.faiseur_id)f=m;});
  return {nom:p.nom,prenoms:p.prenoms,contact:p.contact,zone:p.zone,
    assemblee:l.assemblee||(p.assemblee_id&&p.assemblee_id===mienne?profil.assemblee:(p.assemblee_nom||"")),
    faiseur:f?nomComplet(f):(l.faiseur||p.faiseur_nom||"")};
}
/* Période affichée dans le suivi : la semaine ou le mois qui contient suivi.jour. */
function periodeSuivi(){
  var d=suivi.jour;
  if(suivi.periode==="mois"){var jm=joursEntre(new Date(d.getFullYear(),d.getMonth(),1),new Date(d.getFullYear(),d.getMonth()+1,0));
    return {mois:true,jours:jm,titre:maj(MOIS[d.getMonth()])+" "+d.getFullYear(),present:d.getFullYear()===auj.getFullYear()&&d.getMonth()===auj.getMonth()};}
  var s=semaineDe(d);
  return {mois:false,semaine:s,jours:s.jours,titre:libelleSemaine(s),present:cleJour(s.lundi)===cleJour(semaineDe(auj).lundi)};
}
function decalerSuivi(n){
  var d=new Date(suivi.jour);
  if(suivi.periode==="mois"){d.setDate(1);d.setMonth(d.getMonth()+n);}else d.setDate(d.getDate()+7*n);
  suivi.jour=d>auj?new Date(auj):d;
  afficherSuivi();
}
function afficherSuivi(){
  var r=profil.role==="responsable";
  if(!r||!suivi.filtre)suivi.filtre=r?"assemblee":"disciples";
  $("titreSuivi").textContent=r?"Mon assemblée":"Mes disciples";
  $("filtreSuivi").hidden=!r;
  Array.prototype.forEach.call($("filtreSuivi").querySelectorAll("button"),function(b){b.setAttribute("aria-selected",String(b.getAttribute("data-filtre")===suivi.filtre));});
  Array.prototype.forEach.call($("suPeriode").querySelectorAll("button"),function(b){b.setAttribute("aria-selected",String(b.getAttribute("data-periode")===suivi.periode));});
  $("carteCodeSuivi").hidden=!(r&&profil.code);$("codeSuivi").textContent=profil.code||"";
  var P=periodeSuivi(),deb=P.jours[0],fin=P.jours[P.jours.length-1],an=suivi.jour.getFullYear();
  $("suLabel").textContent=P.titre;$("suSuiv").disabled=P.present;$("suAuj").hidden=P.present;
  titres(r?"Mon assemblée":"Mes disciples",P.titre);
  dire("msgSuivi","Chargement…");
  var cle=cleJour(deb)+suivi.periode+suivi.filtre;suivi.charge=cle;
  var autres=[CLE_PHOTO,"reglages/objectifs"];
  if(P.mois)autres.push("mois/"+cleMois(deb.getFullYear(),deb.getMonth()+1));else autres.push("semaines/"+cleJour(P.semaine.lundi));
  var ids=[];
  Promise.all([C.profilsVisibles(),C.liensVisibles().catch(function(){return [];})]).then(function(r){
    var l=r[0];suivi.liens={};r[1].forEach(function(x){suivi.liens[x.personne]=x;});
    suivi.personnes=l;
    ids=personnesSuivies().map(function(p){return p.id;});
    return Promise.all([C.saisiesDe(ids,cleJour(deb),cleJour(fin),autres),
      C.chapitresDe(ids,an+"-01-01",an+"-12-31").catch(function(){return null;})]);
  }).then(function(res){
    if(suivi.charge!==cle)return;
    suivi.saisies={};suivi.chapitres={};suivi.anChapitres=an;
    res[0].forEach(function(l){(suivi.saisies[l.user_id]=suivi.saisies[l.user_id]||{})[l.cle]=l.donnees;});
    if(res[1])res[1].forEach(function(l){var c=suivi.chapitres[l.user_id]=suivi.chapitres[l.user_id]||{};c[l.cle.slice(6)]={chapitres:l.ch};});
    else suivi.chapitres=null;
    dessinerSuivi(P);
  },function(e){dire("msgSuivi",e.message,"err");});
}
/* Avancement d'une personne dans la lecture de la Bible de l'année affichée. */
function bibleDe(id){
  if(!suivi.chapitres)return null;
  var c=suivi.chapitres[id]||{},an=suivi.anChapitres;
  var lus=chapitresAn(function(k){return c[k]||null;},an).reduce(function(x,y){return x+y;},0);
  return RP.bibleAn(lus,an,auj);
}
function miniBible(b,an){
  var d=el("div",{"class":"ba-mini"}),barre=el("div",{"class":"ba-barre"}),i=el("i",{"class":b.termine?"ok":b.enRetard?"retard":""});
  i.style.width=(b.pct*100).toFixed(1)+"%";barre.appendChild(i);
  if(b.restants){var m=el("span",{title:"Où il faudrait être aujourd'hui"});m.style.left=Math.min(100,b.ideal/b.total*100).toFixed(1)+"%";barre.appendChild(m);}
  d.appendChild(barre);
  d.appendChild(el("small",{},"Bible "+an+" : "+nombreFr(b.lus)+" / "+nombreFr(b.total)+" chapitres ("+Math.round(b.pct*100)+" %)"+
    (b.termine?" · terminée":b.restants?" · "+b.parJour+" chap. par jour pour finir le 31 décembre":" · il manquait "+nombreFr(b.reste))));
  return d;
}
function dessinerSuivi(P){
  var liste=$("listeSuivi"),gens=personnesSuivies(),somme=0,aJour=0,r=profil.role==="responsable";
  var nbJours=P.mois?P.jours.filter(function(d){return cleJour(d)<=cleJour(auj);}).length||1:7;
  liste.textContent="";
  dire("msgSuivi",gens.length?"":(suivi.filtre==="assemblee"?"Aucun membre pour le moment : donnez-leur le code d'invitation.":"Aucun disciple ne vous a encore choisi comme faiseur de disciple."));
  gens.forEach(function(p){
    var sa=suivi.saisies[p.id]||{},jours=P.jours.map(function(d){return sa["jours/"+cleJour(d)]||null;});
    var b=RP.bilanSemaine(jours,sa["reglages/objectifs"],P.mois?nbJours:undefined),t=b.totaux,pct=Math.round(b.score*100),cl=b.score>=0.75?"ok":b.score>=0.5?"moyen":"bas";somme+=b.score;
    if(sa["jours/"+cleJour(auj)]||(suivi.chapitres&&(suivi.chapitres[p.id]||{})[cleJour(auj)]))aJour++;
    var carte=el("article",{"class":"personne"});
    var tete=el("div",{"class":"tete"});
    var av=el("span",{"class":"avatar "+couleurDe(nomComplet(p))});poserAvatar(av,p,(sa[CLE_PHOTO]||{}).img||"");tete.appendChild(av);
    var id=el("div",{"class":"ident"}),nom=el("div",{"class":"nom"},nomComplet(p));
    if(p.role==="responsable")nom.appendChild(el("span",{"class":"badge"},"Dirigeant"));
    id.appendChild(nom);
    var sous=[];if(p.contact)sous.push(p.contact);
    if(r&&suivi.filtre==="assemblee"){var f=profilPdf(p).faiseur;sous.push(f?"Faiseur : "+f:"Pas de faiseur choisi");}
    else{var asm=profilPdf(p).assemblee;if(asm&&asm!==profil.assemblee)sous.push("Assemblée : "+asm);}
    id.appendChild(el("div",{"class":"sous"},sous.join(" · ")));
    tete.appendChild(id);
    var droite=el("div",{style:"text-align:right"});droite.appendChild(el("div",{"class":"score "+cl},pct+" %"));
    droite.appendChild(el("div",{"class":"sous"},t.remplis+" / "+(P.mois?P.jours.length:7)+" jours"));tete.appendChild(droite);
    carte.appendChild(tete);
    var j=el("div",{"class":"jauge"}),i=el("i",{"class":cl==="ok"?"ok":cl==="bas"?"bas":""});i.style.width=pct+"%";j.appendChild(i);carte.appendChild(j);
    var ch=el("div",{"class":"chiffres"});
    [["user",hm(t.seul,1)+" seul"],["group",hm(t.pg,1)+" PG"],["sun",t.nRdqd+" RDQD"],["megaphone",t.ev+" EV"],["book",t.chapitres+" chap."]].concat(t.jc+t.jp?[["flame",(t.jc+t.jp)+" jeûne"]]:[]).forEach(function(x){
      var pu=el("span",{"class":"puce"});pu.appendChild(icone(x[0]));pu.appendChild(document.createTextNode(x[1]));ch.appendChild(pu);});
    carte.appendChild(ch);
    var bi=bibleDe(p.id);if(bi)carte.appendChild(miniBible(bi,suivi.anChapitres));
    var act=el("div",{"class":"actions"});
    var bm=el("button",{"class":"btn",type:"button"});
    if(!P.mois){var bs=el("button",{"class":"btn",type:"button"});
      bs.appendChild(icone("printer"));bs.appendChild(document.createTextNode("PDF semaine"));
      bs.onclick=function(){apercuSemaineDe(p,P.semaine);};act.appendChild(bs);}
    bm.appendChild(icone("printer"));bm.appendChild(document.createTextNode("PDF "+MOIS[suivi.jour.getMonth()]));
    bm.onclick=function(){occuper(bm,apercuMoisDe(p)).catch(function(e){dire("msgSuivi",e.message,"err");});};
    act.appendChild(bm);
    if(LI.actif()){var be=el("button",{"class":"btn",type:"button"});be.appendChild(icone("message"));be.appendChild(document.createTextNode("Écrire"));
      be.onclick=function(){LI.ouvrirConversation(p.id);};act.appendChild(be);}
    carte.appendChild(act);
    carte.appendChild(objectifsDisciple(p,sa,bi));
    if(r&&p.assemblee_id===(serveur.profil&&serveur.profil.assemblee_id))carte.appendChild(gestionMembre(p));
    liste.appendChild(carte);
  });
  var tu=$("suTuiles");tu.textContent="";
  if(gens.length){
    tuile(tu,"users","violet",String(gens.length),suivi.filtre==="assemblee"?"membres":"disciple"+(gens.length>1?"s":""));
    tuile(tu,"target","vert",Math.round(somme/gens.length*100)+" %",P.mois?"score moyen du mois":"score moyen de la semaine");
    tuile(tu,"check","bleu",aJour+" / "+gens.length,"ont rempli aujourd'hui");
  }
}
/* Objectifs d'un disciple : affichés, et modifiables par son faiseur ou le dirigeant (fonction fixer_objectifs). */
function resumeObjectifs(o){return hm(o.priereParJour,1)+" de prière/jour · "+o.chapitresParJour+" chap./jour · "+o.rdqdParSemaine+" RDQD/sem. · "+hm(o.groupeParSemaine,1)+" PG/sem. · "+o.jeuneParSemaine+" jeûne/sem.";}
function objectifsDisciple(p,sa,bi){
  var perso=sa["reglages/objectifs"],o=RP.objectifs(perso),d=el("details",{"class":"obj-disciple"});
  var sm=el("summary",{},"Objectifs");d.appendChild(sm);
  var corps=el("div",{"class":"form-obj-disciple"});
  corps.appendChild(el("p",{"class":"aide"},resumeObjectifs(o)));
  corps.appendChild(el("p",{"class":"objectifs-par"},perso&&perso.parNom?"Fixés par "+perso.parNom+(perso.le?" le "+dateLongue(new Date(perso.le)):""):perso?"Fixés par "+nomComplet(p):"Objectifs par défaut (pas encore fixés)"));
  var f=el("form",{autocomplete:"off"}),champs=el("div",{"class":"champs"}),E={};
  [["priere","Prière seul, par jour (h:mm)","text",enHhmm(o.priereParJour)],["chap","Chapitres lus, par jour","number",o.chapitresParJour],
   ["rdqd","Jours de RDQD, par semaine","number",o.rdqdParSemaine],["groupe","Prière en groupe, par semaine (h:mm)","text",enHhmm(o.groupeParSemaine)],
   ["jeune","Jours de jeûne, par semaine","number",o.jeuneParSemaine]].forEach(function(x){
    var l=el("label",{"class":"champ"},x[1]),inp=el("input",x[2]==="text"?{type:"text",inputmode:"numeric",maxlength:"5",placeholder:"01:00"}:{type:"number",min:"0",max:x[0]==="chap"?"1189":"7",step:"1",inputmode:"numeric"});
    inp.value=x[3];E[x[0]]=inp;l.appendChild(inp);champs.appendChild(l);});
  f.appendChild(champs);
  if(bi&&bi.restants&&!bi.termine){
    var cs=el("div",{"class":"ba-conseil"});cs.appendChild(el("span",{},"Pour finir la Bible le 31 décembre : "+bi.parJour+" chapitre"+(bi.parJour>1?"s":"")+" par jour."));
    var bu=el("button",{"class":"lien",type:"button"},"Utiliser ce rythme");bu.onclick=function(){E.chap.value=bi.parJour;};cs.appendChild(bu);f.appendChild(cs);
  }
  var msg=el("span",{"class":"msg",role:"status"}),act=el("div",{"class":"actions"}),ok=el("button",{"class":"btn vert",type:"submit"});
  ok.appendChild(icone("check"));ok.appendChild(document.createTextNode("Enregistrer les objectifs"));act.appendChild(ok);f.appendChild(act);f.appendChild(msg);
  f.onsubmit=function(e){
    e.preventDefault();
    var pr=versMinutes(E.priere.value),g=versMinutes(E.groupe.value),c=Number(E.chap.value),rd=Number(E.rdqd.value),je=Number(E.jeune.value);
    function dire2(t,genre){msg.textContent=t;msg.className="msg"+(genre==="err"?" err":genre==="ok"?" ok":"");}
    if(pr===null||!isFinite(pr)||g===null||!isFinite(g)){dire2("Écrivez les temps en heures:minutes, par exemple 01:00.","err");return;}
    if(!(c>=0&&c<=1189)||!(rd>=0&&rd<=7)||!(je>=0&&je<=7)){dire2("Vérifiez les nombres (RDQD et jeûne : de 0 à 7 jours).","err");return;}
    occuper(ok,C.fixerObjectifs(p.id,{priereParJour:pr,chapitresParJour:Math.round(c),rdqdParSemaine:Math.round(rd),groupeParSemaine:g,jeuneParSemaine:Math.round(je)})).then(function(res){
      (suivi.saisies[p.id]=suivi.saisies[p.id]||{})["reglages/objectifs"]=res;
      dessinerSuivi(periodeSuivi());dire("msgSuivi","Objectifs de "+nomComplet(p)+" enregistrés.","ok");
    },function(err){
      dire2(err&&(err.code==="PGRST202"||err.statut===404)?"Cette fonction n'est pas encore installée : lancez le fichier supabase/maj-objectifs-faiseur.sql dans Supabase (SQL Editor).":err.message,"err");
    });
  };
  corps.appendChild(f);d.appendChild(corps);
  return d;
}
function gestionMembre(p){
  var d=el("details"),sm=el("summary",{},"Gérer"),act=el("div",{"class":"actions"});d.appendChild(sm);
  var resp=p.role==="responsable";
  var b1=el("button",{"class":"btn",type:"button"},resp?"Retirer le rôle de dirigeant":"Nommer dirigeant");
  var b2=el("button",{"class":"lien danger",type:"button"},"Retirer de l'assemblée");
  b1.onclick=function(){
    confirmer(resp?"Retirer le rôle de dirigeant":"Nommer dirigeant",
      resp?nomComplet(p)+" ne verra plus que ses propres disciples.":nomComplet(p)+" verra les comptes rendus de toute l'assemblée et pourra gérer les membres.",resp?"Retirer le rôle":"Nommer")
    .then(function(ok){if(ok)occuper(b1,C.assemblee.definirResponsable(p.id,!resp)).then(afficherSuivi,function(e){dire("msgSuivi",e.message,"err");});});
  };
  b2.onclick=function(){
    confirmer("Retirer de l'assemblée",nomComplet(p)+" quittera l'assemblée : ni son faiseur de disciple ni les dirigeants ne verront plus ses comptes rendus. Ses saisies restent dans son compte.","Retirer")
    .then(function(ok){if(ok)occuper(b2,C.assemblee.retirer(p.id)).then(function(){return chargerCompte();}).then(afficherSuivi,function(e){dire("msgSuivi",e.message,"err");});});
  };
  act.appendChild(b1);act.appendChild(b2);d.appendChild(act);
  return d;
}
function apercuSemaineDe(p,s){
  var sa=suivi.saisies[p.id]||{},moisRef=suivi.jour.getMonth();
  montrerApercuAutre(RP.semaine({annee:suivi.jour.getFullYear(),mois:moisRef+1,numero:s.numero,profil:profilPdf(p),logo:logo(),
    notes:sa["semaines/"+cleJour(s.lundi)]||{},
    jours:s.jours.map(function(dt){return {date:dt,dansMois:dt.getMonth()===moisRef,donnees:sa["jours/"+cleJour(dt)]||null};})}),
    I18N.f("Compte rendu {x} semaine # {x} #",[nomComplet(p),s.numero,I18N.t(XL.MOIS[moisRef]),suivi.jour.getFullYear()]),true);
}
function apercuMoisDe(p){
  var a=suivi.jour.getFullYear(),m=suivi.jour.getMonth()+1,nb=new Date(a,m,0).getDate();
  return C.saisiesDe([p.id],cleMois(a,m)+"-01",cleMois(a,m)+"-"+pad(nb),["mois/"+cleMois(a,m)]).then(function(lignes){
    var sa={};lignes.forEach(function(l){sa[l.cle]=l.donnees;});
    var jours=[];for(var j=1;j<=31;j++)jours.push(sa["jours/"+cleMois(a,m)+"-"+pad(j)]||null);
    var inf=infosMoisDe(function(k){return sa[k]||null;},a,m,false);inf.dons=donsCalcules(inf);
    montrerApercuAutre(RP.mois({annee:a,mois:m,jours:jours,profil:profilPdf(p),infos:inf,logo:logo()}),I18N.f("Compte rendu {x} {x} #",[nomComplet(p),I18N.t(XL.MOIS[m-1]),a]),false);
  });
}

/* ---------- Impression / PDF ---------- */
function logo(){
  var b=window.MODELE_XL&&window.MODELE_XL.binaire&&window.MODELE_XL.binaire["xl/media/image1.jpeg"];
  return b?"data:image/jpeg;base64,"+b:"";
}
var apercuCourant=null,apercuAutre=null;
function ajusterApercu(){
  var f=$("feuille"),c=$("cadre");
  f.style.transform="none";
  var e=Math.min(1,c.clientWidth/f.offsetWidth);
  f.style.transform="scale("+e+")";c.style.height=Math.ceil(f.offsetHeight*e)+"px";
}
function montrerApercu(html,titre,paysage,excel,finance){
  apercuCourant={titre:titre,paysage:paysage,excel:excel||null,finance:!!finance};
  /* Même modèle que l'original : rapport.js et rapport-finance.js traduisent eux-mêmes leurs libellés ; les noms et notes saisis restent tels quels. */
  $("feuille").setAttribute("translate","no");$("apercuExcel").hidden=!excel;
  $("formatPage").textContent="@page{size:A4 "+(paysage?"landscape":"portrait")+";margin:10mm}";
  $("feuille").innerHTML=html;
  $("page").hidden=true;$("apercu").hidden=false;dire("msgApercu","Dans la fenêtre d'impression, choisissez « Enregistrer au format PDF » ou votre imprimante.");
  window.scrollTo(0,0);ajusterApercu();dire("msgPartage","Le PDF est préparé à partir de la page ci-dessus.");
  /* Préparé d'avance : au toucher de « Partager », le téléphone ouvre son partage tout de suite. */
  setTimeout(function(){if(!$("apercu").hidden)preparerPdf().then(function(){dire("msgPartage","PDF prêt à envoyer.","ok");},function(){dire("msgPartage","");});},400);
}
function montrerApercuAutre(html,titre,paysage,excel,finance){apercuAutre={html:html,titre:titre,paysage:paysage,excel:excel,finance:finance};location.hash="#apercu-autre";}
function afficherApercu(type){
  if(type==="autre"){if(apercuAutre)montrerApercu(apercuAutre.html,apercuAutre.titre,apercuAutre.paysage,apercuAutre.excel,apercuAutre.finance);else location.replace("#suivi");return;}
  if(type==="semaine"){
    var s=semaineDe(jour),moisRef=jour.getMonth();
    montrerApercu(RP.semaine({annee:jour.getFullYear(),mois:moisRef+1,numero:s.numero,profil:profil,logo:logo(),objectifs:lire("reglages/objectifs"),notes:lire("semaines/"+cleJour(s.lundi))||{},
      jours:s.jours.map(function(dt){return {date:dt,dansMois:dt.getMonth()===moisRef,donnees:donneesJour(dt)};})}),
      I18N.f("Compte rendu semaine # {x} #",[s.numero,I18N.t(XL.MOIS[moisRef]),jour.getFullYear()]),true,fichierSemaine);
  }else{
    var a=vueM.a,m=vueM.m,inf=infosMois(a,m),jours=[];
    for(var j=1;j<=31;j++)jours.push(lire("jours/"+cleMois(a,m)+"-"+pad(j)));
    inf.dons=donsCalcules(inf);
    montrerApercu(RP.mois({annee:a,mois:m,jours:jours,profil:profil,infos:inf,logo:logo()}),I18N.f("Compte rendu {x} #",[I18N.t(XL.MOIS[m-1]),a]),false,function(){return fichierMois(a,m);});
  }
}
function imprimer(){
  if(!apercuCourant)return;
  if(window.IMPRESSION_INDISPONIBLE){dire("msgApercu",window.IMPRESSION_INDISPONIBLE,"err");return;}
  if(natif&&natif.imprimer){try{natif.imprimer(apercuCourant.titre,apercuCourant.paysage);}catch(e){dire("msgApercu","L'impression n'a pas pu démarrer.","err");}return;}
  var ancien=document.title;document.title=apercuCourant.titre;
  try{window.print();}catch(e){dire("msgApercu","L'impression n'est pas disponible dans cette vue.","err");}
  document.title=ancien;
}


/* ---------- PDF à partager : la page d'aperçu devient une image, posée sur une feuille A4 (pdf-lib) ---------- */
function chargerPdfLib(){
  if(window.PDFLib)return Promise.resolve(window.PDFLib);
  return new Promise(function(ok,ko){var s=document.createElement("script");s.src="pdf-lib.min.js";
    s.onload=function(){ok(window.PDFLib);};s.onerror=function(){ko(new Error("Le module PDF n'a pas pu être chargé."));};document.head.appendChild(s);});
}
function feuilleEnImage(){
  var f=$("feuille"),w=f.offsetWidth,h=f.offsetHeight,echelle=2;
  var css=Array.prototype.map.call(document.styleSheets,function(ss){try{return Array.prototype.map.call(ss.cssRules,function(r){return r.cssText;}).join("\n");}catch(e){return "";}}).join("\n");
  var clone=f.cloneNode(true);clone.removeAttribute("id");clone.style.transform="none";clone.style.margin="0";clone.style.padding="6mm";clone.style.background="#fff";clone.style.width=w+"px";
  var xml=new XMLSerializer().serializeToString(clone);
  var svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><foreignObject x="0" y="0" width="'+w+'" height="'+h+'"><div xmlns="http://www.w3.org/1999/xhtml" style="width:'+w+'px;background:#fff"><style><![CDATA['+css.replace(/\]\]>/g,"")+']]></style>'+xml+'</div></foreignObject></svg>';
  return new Promise(function(ok,ko){
    var img=new Image();
    img.onload=function(){
      try{var c=document.createElement("canvas");c.width=Math.round(w*echelle);c.height=Math.round(h*echelle);
        var g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
        c.toBlob(function(b){if(!b){ko(new Error("Image du compte rendu impossible."));return;}b.arrayBuffer().then(function(a){ok({png:new Uint8Array(a),w:w,h:h});});},"image/png");
      }catch(e){ko(new Error("Ce navigateur ne permet pas de fabriquer le PDF ici : utilisez « Imprimer / Enregistrer en PDF »."));}
    };
    img.onerror=function(){ko(new Error("Image du compte rendu impossible."));};
    img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
  });
}
function nomPdf(){return ((apercuCourant&&apercuCourant.titre)||"Compte rendu").replace(/[\\/:*?"<>|]+/g," ").replace(/\s+/g," ").trim()+".pdf";}
function fabriquerPdf(){
  if(!apercuCourant)return Promise.reject(new Error("Aucun compte rendu à envoyer."));
  return Promise.all([chargerPdfLib(),feuilleEnImage()]).then(function(r){
    var L=r[0],im=r[1];
    return L.PDFDocument.create().then(function(doc){
      doc.setTitle(apercuCourant.titre);doc.setCreator("Compte rendu spirituel");
      var A4=apercuCourant.paysage?[841.89,595.28]:[595.28,841.89],marge=20;
      return doc.embedPng(im.png).then(function(png){
        var lw=A4[0]-2*marge,lh=A4[1]-2*marge,k=Math.min(lw/im.w,lh/im.h);
        /* Une page si la feuille tient à peu près sur un A4 ; sinon pleine largeur, découpée en plusieurs pages. */
        if(!apercuCourant.finance||im.h*lw/im.w<=lh*1.15){var page=doc.addPage(A4);page.drawImage(png,{x:marge+(lw-im.w*k)/2,y:A4[1]-marge-im.h*k,width:im.w*k,height:im.h*k});return doc.save();}
        k=lw/im.w;var haut=im.h*k,n=Math.ceil(haut/lh);
        for(var i=0;i<n;i++){var p=doc.addPage(A4);p.drawImage(png,{x:marge,y:A4[1]-marge-haut+i*lh,width:lw,height:haut});
          p.drawRectangle({x:0,y:A4[1]-marge,width:A4[0],height:marge,color:L.rgb(1,1,1)});p.drawRectangle({x:0,y:0,width:A4[0],height:marge,color:L.rgb(1,1,1)});}
        return doc.save();
      });
    });
  }).then(function(octets){return {octets:octets,nom:nomPdf()};});
}
function messagePartage(){
  var p=profil||{};
  return (apercuCourant?apercuCourant.titre:"Compte rendu")+(nomComplet(p)?" de "+nomComplet(p):"")+" — envoyé depuis l'application Compte rendu spirituel.";
}
var pdfPret=null;
function preparerPdf(){
  dire("msgPartage","Préparation du PDF…");
  if(pdfPret&&pdfPret.titre===(apercuCourant&&apercuCourant.titre)&&pdfPret.html===$("feuille").innerHTML)return Promise.resolve(pdfPret.pdf);
  return fabriquerPdf().then(function(pdf){pdfPret={titre:apercuCourant.titre,html:$("feuille").innerHTML,pdf:pdf};return pdf;});
}
function partagerPdf(canal){
  var b={partager:"pdfPartager",whatsapp:"pdfWhatsapp",email:"pdfEmail",telecharger:"pdfTelecharger"}[canal];
  occuper($(b),preparerPdf().then(function(pdf){
    var fichier=null;try{fichier=new File([pdf.octets],pdf.nom,{type:"application/pdf"});}catch(e){}
    var texte=messagePartage();
    /* Le partage du téléphone (WhatsApp, Gmail, Messages…) joint le PDF lui-même. */
    if(canal!=="telecharger"&&fichier&&navigator.canShare&&navigator.canShare({files:[fichier]})){
      return navigator.share({files:[fichier],title:pdf.nom,text:texte}).then(function(){dire("msgPartage","PDF partagé.","ok");},function(e){
        if(e&&e.name==="AbortError"){dire("msgPartage","Partage annulé.");return;}
        return remettreFichier(pdf.nom,pdf.octets,"application/pdf").then(function(m){dire("msgPartage",m+" Envoyez-le depuis WhatsApp ou votre messagerie.","ok");});});
    }
    /* Sinon : le PDF est téléchargé, puis WhatsApp ou la messagerie s'ouvre avec un message prêt ; il reste à joindre le fichier. */
    return remettreFichier(pdf.nom,pdf.octets,"application/pdf").then(function(m){
      if(canal==="whatsapp"){window.open("https://wa.me/?text="+encodeURIComponent(texte+" (PDF joint : "+pdf.nom+")"),"_blank");dire("msgPartage",m+" WhatsApp s'ouvre : joignez le fichier « "+pdf.nom+" ».","ok");}
      else if(canal==="email"){location.href="mailto:?subject="+encodeURIComponent(apercuCourant.titre)+"&body="+encodeURIComponent(texte+"\n\nLe compte rendu est en pièce jointe ("+pdf.nom+").");dire("msgPartage",m+" Joignez « "+pdf.nom+" » au message.","ok");}
      else if(canal==="partager")dire("msgPartage",m+" Le partage direct n'est pas proposé par ce navigateur : envoyez le fichier depuis WhatsApp ou votre messagerie.","ok");
      else dire("msgPartage",m,"ok");
    });
  })).catch(function(e){dire("msgPartage",e.message,"err");});
}
/* ---------- Fichiers : Excel et sauvegarde ---------- */
function versBase64(octets){
  var bin="";for(var i=0;i<octets.length;i+=8192)bin+=String.fromCharCode.apply(null,octets.subarray(i,i+8192));
  return btoa(bin);
}
/* Remet un fichier à la personne. Renvoie une promesse du message à afficher. */
function remettreFichier(nom,octets,mime){
  if(natif){
    var res=natif.enregistrerFichier(nom,versBase64(octets),mime);
    if(res!=="ok")return Promise.reject(new Error(res));
    return Promise.resolve("Fichier enregistré dans Téléchargements.");
  }
  if(window.REMETTRE_FICHIER)return window.REMETTRE_FICHIER(nom,octets,mime);
  var a=el("a",{download:nom}),url=URL.createObjectURL(new Blob([octets],{type:mime}));
  a.href=url;document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(url);},4000);
  return Promise.resolve("Fichier téléchargé.");
}
var MIME_XL="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
function nomFichier(s){return s.replace(/[\\/:*?"<>|]+/g," ").replace(/\s+/g,"_").replace(/^_|_$/g,"");}
function exporter(){
  var b=$("btnXl");b.disabled=true;dire("msgXl","Préparation du fichier…");
  fichierMois(vueM.a,vueM.m).then(function(f){return remettreFichier(f.nom,f.octets,MIME_XL);}).then(function(msg){dire("msgXl",msg,"ok");},function(e){
    dire("msgXl",e&&e.code==="declined"?"Téléchargement annulé.":(e&&e.message)||"Le fichier n'a pas pu être créé. Réessayez.","err");}).then(function(){b.disabled=false;});
}
function fichierMois(a,m){
  if(typeof JSZip==="undefined"||!window.MODELE_XL)return Promise.reject(new Error("Le modèle Excel n'a pas pu être chargé."));
  var jours={},semaines={};
  XL.semainesDuMois(a,m).forEach(function(s){
    var notes=lire("semaines/"+cleJour(s.lundi));if(notes)semaines[cleJour(s.lundi)]=notes;
    s.jours.forEach(function(dt){var d=donneesJour(dt);if(d)jours[cleJour(dt)]=d;});
  });
  var p=profil||{},inf=infosMois(a,m);
  return XL.construire(window.MODELE_XL,{annee:a,mois:m,jours:jours,semaines:semaines,infos:inf,
    entete:{nom:nomComplet(p),faiseur:p.faiseur||"",assemblee:(p.assemblee||"")+(p.zone?" • "+p.zone:"")},traduire:I18N.t},JSZip).then(function(octets){
    return {nom:nomFichier(I18N.f("Compte rendu spirituel {x} #",[I18N.t(XL.MOIS[m-1]),a]))+".xlsx",octets:octets};
  });
}
/* ---------- Excel de la semaine (compte rendu spirituel) ---------- */
function fichierSemaine(){
  /* Le classeur d'origine (feuille MOIS, Semaine 1 à 6, Tableau de bord), nommé pour la semaine. */
  var s=semaineDe(jour),a=jour.getFullYear(),m=jour.getMonth()+1;
  return fichierMois(a,m).then(function(f){return {nom:nomFichier(I18N.f("Compte rendu spirituel semaine # {x} #",[s.numero,I18N.t(XL.MOIS[m-1]),a]))+".xlsx",octets:f.octets};});
}
function exporterSemaine(){
  var b=$("btnXlSemaine");enregistrerSemaine();b.disabled=true;dire("msgXlSemaine","Préparation du fichier…");
  fichierSemaine().then(function(f){return remettreFichier(f.nom,f.octets,MIME_XL);}).then(function(m){dire("msgXlSemaine",m,"ok");},function(e){
    dire("msgXlSemaine",e&&e.code==="declined"?"Téléchargement annulé.":(e&&e.message)||"Le fichier n'a pas pu être créé. Réessayez.","err");}).then(function(){b.disabled=false;});
}
/* ---------- Rapports financiers (PDF et Excel) ---------- */
function optionsRapportFin(){
  return {reglages:lire("finance/reglages"),nom:nomComplet(profil||{}),logo:logo(),aujourdhui:auj,noms:{mois:MOIS,moisC:MOIS_C},droite:!!(self.I18N&&I18N.rtl)};
}
function optionsFinMois(){var o=optionsRapportFin();o.annee=finM.a;o.mois=finM.m;o.donnees=lire("finance/mois/"+FIN.cleMois(finM.a,finM.m));return o;}
function optionsFinAn(){var o=optionsRapportFin();o.annee=finAn;o.lireMois=function(k){return lire("finance/mois/"+k);};return o;}
function titreFin(an){var T=self.I18N?I18N.t:function(s){return s;};return an?T("Rapport financier de l'année")+" "+finAn:T("Rapport financier du mois")+" "+maj(MOIS[finM.m-1])+" "+finM.a;}
function fichierFin(an){
  if(typeof JSZip==="undefined"||!self.Tableur)return Promise.reject(new Error("Le fichier n'a pas pu être créé. Réessayez."));
  var f=an?RapportFinance.excelAnnee(optionsFinAn()):RapportFinance.excelMois(optionsFinMois());
  return Tableur.creer(f,JSZip).then(function(octets){return {nom:nomFichier(an?"Finances_"+finAn:"Finances_"+FIN.cleMois(finM.a,finM.m))+".xlsx",octets:octets};});
}
function rapportFin(an){
  var html=an?RapportFinance.htmlAnnee(optionsFinAn()):RapportFinance.htmlMois(optionsFinMois());
  montrerApercuAutre(html,titreFin(an),false,function(){return fichierFin(an);},true);
}
function excelFin(an){
  var b=$(an?"btnXlFinAn":"btnXlFinMois"),msg=an?"msgRapportFinAn":"msgRapportFinMois";b.disabled=true;dire(msg,"Préparation du fichier…");
  fichierFin(an).then(function(f){return remettreFichier(f.nom,f.octets,MIME_XL);}).then(function(m){dire(msg,m,"ok");},function(e){
    dire(msg,e&&e.code==="declined"?"Téléchargement annulé.":(e&&e.message)||"Le fichier n'a pas pu être créé. Réessayez.","err");}).then(function(){b.disabled=false;});
}
function excelApercu(){
  if(!apercuCourant||!apercuCourant.excel)return;
  var b=$("apercuExcel");
  occuper(b,apercuCourant.excel().then(function(f){return remettreFichier(f.nom,f.octets,MIME_XL);})).then(function(m){dire("msgPartage",m,"ok");},function(e){
    dire("msgPartage",e&&e.code==="declined"?"Téléchargement annulé.":(e&&e.message)||"Le fichier n'a pas pu être créé. Réessayez.","err");});
}
function sauvegarder(){
  var donnees={},r=racine();
  try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);
    if(k.indexOf(r)===0&&/^(jours|semaines|mois|reglages)\//.test(k.slice(r.length)))donnees[k.slice(r.length)]=JSON.parse(localStorage.getItem(k));}}catch(e){}
  var texte=JSON.stringify({application:"compte-rendu-spirituel",version:3,date:new Date().toISOString(),donnees:donnees});
  remettreFichier("Sauvegarde_compte_rendu_"+cleJour(new Date())+".json",new TextEncoder().encode(texte),"application/json")
    .then(function(msg){dire("msgSauve",msg,"ok");},function(){dire("msgSauve","La sauvegarde n'a pas pu être créée.","err");});
}
function restaurer(fichier){
  var lecteur=new FileReader();
  lecteur.onerror=function(){dire("msgSauve","Le fichier n'a pas pu être lu.","err");};
  lecteur.onload=function(){
    try{
      var s=JSON.parse(lecteur.result);
      if(!s||s.application!=="compte-rendu-spirituel"||typeof s.donnees!=="object")throw new Error("format");
      var n=0;
      Object.keys(s.donnees).forEach(function(k){
        var ok=/^(jours\/\d{4}-\d{2}-\d{2}|semaines\/\d{4}-\d{2}-\d{2}|mois\/\d{4}-\d{2}|reglages\/dons)$/.test(k)||(!enLigne&&k==="reglages/profil");
        if(!ok)return;
        ecrire(k,s.donnees[k]);if(k.indexOf("jours/")===0)n++;
      });
      if(!enLigne){profil=lire("reglages/profil")||profil;majIdentite();}
      signalerNatif(cleJour(auj),donneesJour(auj));
      afficherMois();dire("msgSauve","Sauvegarde restaurée : "+n+" jour"+(n>1?"s":"")+".","ok");
    }catch(e){dire("msgSauve","Ce fichier n'est pas une sauvegarde de cette application.","err");}
  };
  lecteur.readAsText(fichier);
}

/* ---------- Rappels (application Android) ---------- */
function enMinutes(v){var m=/^(\d{1,2}):(\d{2})/.exec(v||"");return m?Number(m[1])*60+Number(m[2]):null;}
function enHeure(min){return pad(Math.floor(min/60))+":"+pad(min%60);}
function horaires(){
  var d=enMinutes($("r-debut").value),f=enMinutes($("r-fin").value),p=Number($("r-pas").value)*60,l=[];
  if(d===null||f===null||!p)return l;
  for(var t=d;t<=Math.max(d,f);t+=p)l.push(enHeure(t));
  return l;
}
function majListeRappels(){var l=horaires();$("r-liste").textContent=l.length?"Rappels à "+l.join(", ")+".":"";}
function initRappels(){
  $("rappelNatif").hidden=false;$("rappelWeb").textContent="Pour ne pas oublier la prière, la méditation et l'évangélisation.";
  var r={actif:true,debut:240,pas:3,fin:1320,autorise:true};
  try{var lu=JSON.parse(natif.lireRappel());for(var k in lu)r[k]=lu[k];}catch(e){}
  $("r-actif").checked=!!r.actif;$("r-debut").value=enHeure(r.debut);$("r-pas").value=String(r.pas);$("r-fin").value=enHeure(r.fin);
  majListeRappels();
  if(r.actif&&!r.autorise)dire("msgRappel","Autorisez les notifications pour recevoir les rappels.","err");
  ["r-debut","r-pas","r-fin"].forEach(function(id){$(id).addEventListener("input",majListeRappels);});
  $("btnRappel").onclick=function(){
    var d=enMinutes($("r-debut").value),f=enMinutes($("r-fin").value);
    if(d===null||f===null){dire("msgRappel","Choisissez les deux horaires.","err");return;}
    if(f<d){dire("msgRappel","Le dernier rappel doit être après le premier.","err");return;}
    natif.definirRappel($("r-actif").checked,d,Number($("r-pas").value),f);
    dire("msgRappel",$("r-actif").checked?"Rappels programmés":"Rappels désactivés","ok");
  };
  signalerNatif(cleJour(auj),donneesJour(auj));
}

/* ---------- Navigation ---------- */
/* ================== Accueil (choix de l'espace) et Finances ================== */
var FIN=self.Finances;
var finM={a:auj.getFullYear(),m:auj.getMonth()+1},finAn=auj.getFullYear(),finFiltre="",depEnEdition="",reglagesEdition=null;
var VUES_FIN={finance:1,depenses:1,budgets:1,bilan:1,finreglages:1};
function finReglages(){return FIN.reglages(lire("finance/reglages"));}
function finMois(a,m){return FIN.mois(lire("finance/mois/"+FIN.cleMois(a,m)));}
function ecrireFinMois(a,m,M){ecrire("finance/mois/"+FIN.cleMois(a,m),{salaire:M.salaire,autres:M.autres,depenses:M.depenses});}
function nombre(v){return FIN.formater(v,"");}
function argent(v,court,R){return FIN.formater(v,(R||finReglages()).devise,court);}
function pct(x){return x===null||x===undefined?"–":(Math.round(x*1000)/10).toString().replace(".",",")+" %";}
function nomMoisFin(){return maj(MOIS[finM.m-1])+" "+finM.a;}
function resumeFin(){return FIN.resume(finReglages(),finMois(finM.a,finM.m),finM.a,finM.m,auj);}
function decalerFinMois(n){var d=new Date(finM.a,finM.m-1+n,1);finM={a:d.getFullYear(),m:d.getMonth()+1};finFiltre="";annulerEditionDepense();rafraichirVue();}
function champMontant(id){var v=FIN.lireMontant($(id).value);return v;}

/* ---------- Instruments (cuir et cuivre) ---------- */
/* Chiffres lumineux (tubes Nixie) ou compteur mécanique : un caractère par case, le texte reste lisible tel quel. */
function chiffres(e,texte,genre){
  if(self.I18N)texte=I18N.t(texte);
  e.textContent="";e.setAttribute("aria-label",texte);
  /* Écritures liées (arabe, ourdou, indiennes…) : pas de découpage lettre par lettre. */
  if(/[^\u0000-\u024F\u2000-\u206F\u20A0-\u20CF\u2212]/.test(String(texte))){e.textContent=texte;e.classList.add("texte-libre");return;}
  e.classList.remove("texte-libre");
  /* Largeur du texte (en « roues ») : sert à réduire les chiffres pour qu'ils tiennent toujours dans leur boîtier. */
  var unites=0;String(texte).split("").forEach(function(c){unites+=/\s|\u202f|\u00a0/.test(c)?.3:/[:.,%−-]/.test(c)?.6:1;});
  e.style.setProperty("--n",unites.toFixed(2));e.style.setProperty("--c",String(texte).length);
  String(texte).split("").forEach(function(c,i){
    var vide=/\s|\u202f|\u00a0/.test(c),sep=/[:.,%−-]/.test(c);
    var x=el("span",{"class":(genre==="nixie"?"tube":"roue")+(vide?" vide":sep?" sep":""),"aria-hidden":"true"},vide?" ":c);
    x.style.animationDelay=(i*0.06)+"s";e.appendChild(x);
  });
}
/* Cadran en arc : segments rouges → verts, allumés jusqu'à la valeur. */
function cadran(e,v){
  var n=22,s='<svg viewBox="0 0 120 70"><path d="M10 64 A50 50 0 0 1 110 64" fill="none" stroke="#1A0F08" stroke-width="16" stroke-linecap="round"/>',allumes=Math.round(Math.max(0,Math.min(1,v))*n);
  for(var i=0;i<n;i++){
    var a=Math.PI*(1-(i+.5)/n),r1=42,r2=54,x1=60+r1*Math.cos(a),y1=64-r1*Math.sin(a),x2=60+r2*Math.cos(a),y2=64-r2*Math.sin(a);
    var h=Math.round(8+i/(n-1)*112),c="hsl("+h+",85%,52%)";
    s+='<line x1="'+x1.toFixed(1)+'" y1="'+y1.toFixed(1)+'" x2="'+x2.toFixed(1)+'" y2="'+y2.toFixed(1)+'" stroke="'+c+'" stroke-width="4.2" stroke-linecap="round" class="seg'+(i<allumes?" on":"")+'" style="animation-delay:'+(i*0.04)+'s"/>';
  }
  e.innerHTML=s+'</svg>';
}
var VERSETS=[["« Cherchez premièrement le royaume et la justice de Dieu ; et toutes ces choses vous seront données par-dessus. »","Matthieu 6.33"],
  ["« Priez sans cesse. »","1 Thessaloniciens 5.17"],["« Approchez-vous de Dieu, et il s'approchera de vous. »","Jacques 4.8"],
  ["« Ta parole est une lampe à mes pieds, et une lumière sur mon sentier. »","Psaume 119.105"],
  ["« Honore l'Éternel avec tes biens, et avec les prémices de tout ton revenu. »","Proverbes 3.9"]],numVerset=0,minuterieVerset=null;
function tournerVerset(){
  var c=$("chVerset"),r=$("chVersetRef");if(!c)return;
  c.classList.add("efface");setTimeout(function(){numVerset=(numVerset+1)%VERSETS.length;c.textContent=VERSETS[numVerset][0];r.textContent=VERSETS[numVerset][1];c.classList.remove("efface");},500);
}
function afficherChoix(){
  titres("Accueil","Choisissez votre espace");
  var p=profil||{},pr=(p.prenoms||"").split(" ")[0]||"",h=new Date().getHours();
  $("chSalut").textContent=(h<12?"Bonjour":h<18?"Bon après-midi":"Bonsoir")+(pr?" "+pr.toUpperCase():"")+" 👋";
  var d=donneesJour(auj),t=RP.totaux([d]);
  var mp=t.seul+t.pg+minutesAjoutees(d,"prier");chiffres($("chPriere"),mp?hm(mp):"0:00","nixie");
  var b=RP.bilanSemaine(semaineDe(auj).jours.map(donneesJour),lire("reglages/objectifs"));
  $("chScore").textContent=Math.round(b.score*100)+" %";cadran($("chJauge"),b.score);
  $("chLed").className="sp-led"+(etat(d).nb===3?" vert":" orange");
  var R=finReglages(),r=FIN.resume(R,finMois(auj.getFullYear(),auj.getMonth()+1),auj.getFullYear(),auj.getMonth()+1,auj);
  chiffres($("chReste"),r.revenus?argent(r.reste,true,R):"À saisir","compteur");
  chiffres($("chDepenses"),argent(r.depensesMois,true,R),"compteur");
  var rs=ESP.resume();[["cpPriere","priere"],["cpEvangelisation","evangelisation"],["cpJeune","jeune"],["cpAssemblee","assemblee"],["cpFormation","formation"]].forEach(function(x){$(x[0]).textContent=rs[x[1]]||"";});
  clearInterval(minuterieVerset);minuterieVerset=setInterval(function(){if(vueActuelle==="choix")tournerVerset();},9000);
  ajusterChoix();setTimeout(ajusterChoix,350);
}
/* Accueil : toute la page tient dans l'écran, sans défilement (réduite sur petit écran, agrandie sur grand écran). */
function ajusterChoix(){
  var v=$("vueChoix");if(!v||v.hidden||vueActuelle!=="choix")return;
  var page=v.parentElement,cs=getComputedStyle(page),large=window.innerWidth>=960;
  v.style.zoom="";v.style.marginTop="";
  var bas=window.innerHeight-parseFloat(cs.paddingBottom||0)-(large?0:4);
  var dispoL=page.clientWidth-parseFloat(cs.paddingLeft||0)-parseFloat(cs.paddingRight||0);
  /* Deux ou trois passes : on mesure la place réellement prise, puis on corrige le facteur. */
  var z=1;
  for(var k=0;k<3;k++){
    var r=v.getBoundingClientRect(),haut=large?parseFloat(cs.paddingTop||0):r.top,h=r.height;if(!h)return;
    var cible=z*(bas-haut)/h;
    if(large)cible=Math.min(cible,z*dispoL/r.width,1.75);else cible=Math.min(cible,1);
    if(Math.abs(cible-z)<.003)break;
    z=cible;v.style.zoom=z.toFixed(4);
  }
  /* Ce qui reste (tablette) : la page est centrée verticalement. */
  if(!large){var r2=v.getBoundingClientRect(),reste=bas-r2.bottom;if(reste>8)v.style.marginTop=Math.floor(reste/2/z)+"px";}
}
window.addEventListener("resize",function(){ajusterChoix();});

/* ---------- Tableau de bord ---------- */
function rangeeIndic(boite,ic,lib,val){var r=el("div",{"class":"fin-indic-l"});r.appendChild(icone(ic));r.appendChild(el("span",{},lib));r.appendChild(el("b",{},val));boite.appendChild(r);}
function objectifFin(boite,titre,fait,cible,couleur,message,R){
  var d=el("div",{"class":"fin-obj"}),p=cible?Math.min(1,fait/cible):0;
  var t=el("div",{"class":"fin-obj-tete"});t.appendChild(el("b",{},titre));t.appendChild(el("span",{},cible?Math.round(fait/cible*100)+" %":"–"));d.appendChild(t);
  var j=el("div",{"class":"fin-jauge"}),i=el("i");i.style.width=(p*100)+"%";i.style.background=couleur;j.appendChild(i);d.appendChild(j);
  d.appendChild(el("small",{},argent(fait,true,R)+" sur "+(cible?argent(cible,true,R):"objectif non fixé")+(message?" · "+message:"")));
  boite.appendChild(d);
}
function donutFin(boite,parts,centre,sous){
  var Rr=74,Cc=2*Math.PI*Rr,somme=parts.reduce(function(x,p){return x+p.v;},0),vis=parts.filter(function(p){return p.v>0;}),off=0;
  var s='<svg viewBox="0 0 200 200" role="img" aria-label="Répartition des dépenses"><circle cx="100" cy="100" r="'+Rr+'" fill="none" stroke="#e4ecf9" stroke-width="18"/>';
  vis.forEach(function(p){var L=Cc*p.v/somme,g=vis.length>1?3:0;
    s+='<circle cx="100" cy="100" r="'+Rr+'" fill="none" stroke="'+p.c+'" stroke-width="18" stroke-linecap="butt" stroke-dasharray="'+Math.max(.5,L-g).toFixed(2)+' '+Cc.toFixed(2)+'" stroke-dashoffset="'+(-off).toFixed(2)+'" transform="rotate(-90 100 100)"/>';off+=L;});
  s+='<text x="100" y="98" class="sy-total fin-dt">'+centre+'</text><text x="100" y="122" class="sy-sous">'+sous+'</text></svg>';
  boite.innerHTML=s;
}
function ligneDepense(dp,R,avecActions){
  var c=null;R.categories.forEach(function(x){if(x.id===dp.cat)c=x;});
  var l=el("div",{"class":"fin-dep"}),pt=el("span",{"class":"fin-point"});pt.style.background=c?FIN.couleurCategorie(R,c.id):"#B9C0D8";l.appendChild(pt);
  var t=el("div",{"class":"fin-dep-txt"});t.appendChild(el("b",{},dp.desc||(c?c.nom:"Dépense")));
  t.appendChild(el("small",{},(c?c.nom:"Non classé")+(dp.paiement?" · "+dp.paiement:"")+(avecActions?"":" · "+dp.jour+" "+MOIS_C[finM.m-1])));l.appendChild(t);
  l.appendChild(el("b",{"class":"fin-dep-mt"},"−"+argent(dp.montant,true,R)));
  if(avecActions){
    var m=el("button",{type:"button","class":"fin-mini","data-modifier":dp.id,"aria-label":"Modifier « "+(dp.desc||"dépense")+" »"});m.appendChild(icone("pencil"));l.appendChild(m);
    var x=el("button",{type:"button","class":"fin-mini rouge","data-supprimer":dp.id,"aria-label":"Supprimer « "+(dp.desc||"dépense")+" »"});x.appendChild(icone("trash"));l.appendChild(x);
  }
  return l;
}
/* Jauges en demi-cercle, comme la Régularité de la synthèse : dons, épargne, dépenses courantes. */
function jaugeFin(titre,fait,cible,detail,couleur){
  var d=jauge(titre,cible?fait/cible:0,detail,couleur);
  d.querySelector("b").textContent=cible?Math.round(fait/cible*100)+" %":"–";
  return d;
}
function jaugesFin(boite,r,R){
  boite.textContent="";
  var part=String(R.partDons).replace(".",",")+" %";
  boite.appendChild(jaugeFin("Dons au Seigneur ("+part+")",r.dons,r.objectifDons,
    r.objectifDons?argent(r.dons,true,R)+" sur "+argent(r.objectifDons,true,R)+(r.resteADonner?" · reste "+argent(r.resteADonner,true,R):" · atteint ✓"):"revenus à saisir","#FFC21A"));
  boite.appendChild(jaugeFin("Épargne du mois",r.epargne,r.objectifEpargne,
    r.objectifEpargne?argent(r.epargne,true,R)+" sur "+argent(r.objectifEpargne,true,R):argent(r.epargne,true,R)+" · pas d'objectif","#5A4FCF"));
  var dc=r.courantes+r.nonClasse,dep=r.budgetCourantes&&dc>r.budgetCourantes;
  boite.appendChild(jaugeFin("Budget dépenses",dc,r.budgetCourantes,
    r.budgetCourantes?argent(dc,true,R)+" sur "+argent(r.budgetCourantes,true,R)+(dep?" · dépassé":""):argent(dc,true,R)+" · pas de budget",dep?"#E5484D":"#12A89A"));
}
/* Légende en pastilles, deux par ligne, comme la Répartition du temps. */
function legendeFin(lg,parts,somme,vide){
  lg.textContent="";
  if(!parts.length){lg.appendChild(el("p",{"class":"fin-vide"},vide));return;}
  var vus=parts.slice(0,7);
  if(parts.length>7)vus.push({v:parts.slice(7).reduce(function(x,p){return x+p.v;},0),lib:"Autres catégories",c:"#D5DAEA"});
  vus.forEach(function(p){var c=el("div",{"class":"sy-cle"}),i=el("i");i.style.background=p.c;c.appendChild(i);c.appendChild(el("span",{},p.lib));c.appendChild(el("b",{},Math.round(p.v/somme*100)+" %"));lg.appendChild(c);});
}
function afficherFinance(){
  var R=finReglages(),M=finMois(finM.a,finM.m),r=FIN.resume(R,M,finM.a,finM.m,auj);
  titres("Mes finances",nomMoisFin());
  Array.prototype.forEach.call(document.querySelectorAll(".fin-mois-nom"),function(b){b.textContent=nomMoisFin();});
  $("fHero").classList.toggle("negatif",r.revenus>0&&r.reste<0);
  chiffres($("fReste"),r.revenus?argent(r.reste,true,R):"À saisir","compteur");
  $("fResteSous").textContent=r.revenus?(r.reste<0?"Vous avez dépensé plus que vos revenus ce mois-ci.":"disponibles sur "+argent(r.revenus,false,R)+" de revenus"):"Indiquez votre salaire plus bas pour voir ce qu'il vous reste.";
  $("fRatio").textContent=r.revenus?Math.round(r.totalSorties/r.revenus*100)+" % utilisés":nomMoisFin();
  $("fBarreSorties").style.width=(r.revenus?Math.min(100,r.totalSorties/r.revenus*100):0)+"%";
  $("fRevenus").textContent=argent(r.revenus,true,R);$("fSorties").textContent=argent(r.totalSorties,true,R);
  $("fDepenses").textContent=argent(r.depensesMois,true,R);$("fDepensesSous").textContent=r.budgetCourantes?"budget "+argent(r.budgetCourantes+(R.categories.filter(function(c){return c.type==="offrandes";})[0]||{budget:0}).budget,true,R):r.nb+" dépense"+(r.nb>1?"s":"");
  $("fDons").textContent=argent(r.donsDieu,true,R);$("fDonsSous").textContent=pct(r.pctDons)+(r.base?" de "+(R.base==="salaire"?"votre salaire":"vos revenus"):"");
  $("fEpargne").textContent=argent(r.epargne,true,R);$("fEpargneSous").textContent=r.revenus?pct(r.epargne/r.revenus)+" des revenus"+(r.objectifEpargne?" · objectif "+argent(r.objectifEpargne,true,R):""):r.objectifEpargne?"objectif "+argent(r.objectifEpargne,true,R):"pas d'objectif";
  $("fProjets").textContent=argent(r.projets,true,R);
  var bp=(R.categories.filter(function(c){return c.type==="projets";})[0]||{}).budget;$("fProjetsSous").textContent=r.revenus?pct(r.projets/r.revenus)+" des revenus"+(bp?" · budget "+argent(bp,true,R):""):bp?"budget "+argent(bp,true,R):"";
  if(!$("formRevenus").contains(document.activeElement)){
    $("fr-salaire").value=M.salaire?FIN.formater(M.salaire,""):"";$("fr-autres").value=M.autres?FIN.formater(M.autres,""):"";
    var md=montantAuto(M,"dons"),me=montantAuto(M,"epargne");$("fr-dons").value=md?FIN.formater(md,""):"";$("fr-epargne").value=me?FIN.formater(me,""):"";
  }
  majAidesRevenus();
  jaugesFin($("fObjectifs"),r,R);
  var parts=r.lignes.filter(function(l){return l.realise>0;}).map(function(l){return {v:l.realise,lib:l.nom,c:FIN.couleurCategorie(R,l.id)};});
  if(r.nonClasse)parts.push({v:r.nonClasse,lib:"Non classé",c:"#B9C0D8"});
  parts.sort(function(x,y){return y.v-x.v;});
  var somme=parts.reduce(function(x,p){return x+p.v;},0);
  donutFin($("fDonut"),parts,nombre(somme),R.devise);
  $("fcRevenus").textContent=argent(r.revenus,true,R);$("fcDons").textContent=argent(r.donsDieu,true,R);
  $("fcEpargne").textContent=argent(r.epargne+r.projets,true,R);$("fcNb").textContent=String(r.nb);
  legendeFin($("fLegende"),parts,somme,"Aucune dépense ce mois-ci.");
  var ind=$("fIndic");ind.textContent="";
  rangeeIndic(ind,"receipt","Dépense moyenne par jour",argent(r.moyenne,true,R));
  rangeeIndic(ind,"trend","Projection fin de mois",r.projection===null?"dès le 5e jour":argent(r.projection,true,R));
  rangeeIndic(ind,"flame","Jour le plus dépensier",r.jourMax?r.jourMax+" "+MOIS_C[finM.m-1]+" · "+argent(r.montantJourMax,true,R):"–");
  rangeeIndic(ind,"coins","Dépenses ÷ revenus",pct(r.ratio));
  rangeeIndic(ind,"check","Dépenses notées",String(r.nb));
  var vals=[],labs=[],cour=finM.a===auj.getFullYear()&&finM.m===auj.getMonth()+1;
  for(var j=1;j<=r.jours;j++){vals.push(r.parJour[j]||0);labs.push(String(j));}
  graphe($("fJours"),[{valeurs:vals,couleur:"#F2546A"},{valeurs:vals.map(function(){return r.moyenne||0;}),couleur:"#5A4FCF"}],labs,cour?auj.getDate()-1:-1,true);
  var dl=$("fDernieres");dl.textContent="";
  var tri=M.depenses.slice().sort(function(x,y){return y.jour-x.jour;}).slice(0,5);
  if(!tri.length)dl.appendChild(el("p",{"class":"fin-vide"},"Aucune dépense notée. Touchez « + Dépense » pour commencer."));
  tri.forEach(function(dp){dl.appendChild(ligneDepense(dp,R,false));});
}
/* Don à Dieu et épargne saisis avec le salaire : une ligne « automatique » par mois dans la catégorie
   « Dons au Seigneur » ou « Épargne », comptée partout comme une dépense ordinaire (tableau, budgets, bilan, Excel). */
var LIBELLE_AUTO={dons:"Don à Dieu du mois",epargne:"Épargne du mois"};
function montantAuto(M,type){return M.depenses.reduce(function(t,d){return t+(d.auto===type?n0(d.montant):0);},0);}
function poserAuto(M,type,montant,R){
  var cat=R.categories.filter(function(c){return c.type===type;})[0];if(!cat)return;
  var ancien=M.depenses.filter(function(d){return d.auto===type;})[0];
  M.depenses=M.depenses.filter(function(d){return d.auto!==type;});
  if(!montant)return;
  var J=FIN.joursDuMois(finM.a,finM.m),cour=finM.a===auj.getFullYear()&&finM.m===auj.getMonth()+1,passe=new Date(finM.a,finM.m,0)<auj;
  M.depenses.push({id:ancien?ancien.id:"d"+Date.now().toString(36)+type,jour:ancien?ancien.jour:(cour?auj.getDate():passe?J:1),
    desc:LIBELLE_AUTO[type],cat:cat.id,montant:montant,paiement:ancien?ancien.paiement||"":"",auto:type});
}
/* Objectif des dons (25 % par défaut) recalculé pendant la saisie du salaire. */
function majAidesRevenus(){
  var R=finReglages(),s=FIN.lireMontant($("fr-salaire").value),a=FIN.lireMontant($("fr-autres").value);
  s=isNaN(s)?0:s||0;a=isNaN(a)?0:a||0;
  var base=R.base==="salaire"?s:s+a,obj=Math.round(R.partDons/100*base),part=String(R.partDons).replace(".",",")+" %";
  var d=FIN.lireMontant($("fr-dons").value);d=isNaN(d)?0:d||0;
  $("fr-donsAide").textContent=base?"Objectif "+part+" : "+argent(obj,true,R)+(d?(d>=obj?" · atteint ✓":" · reste "+argent(obj-d,true,R)):""):"Objectif "+part+" du "+(R.base==="salaire"?"salaire":"salaire + autres revenus");
  var e=FIN.lireMontant($("fr-epargne").value);e=isNaN(e)?0:e||0;
  $("fr-epargneAide").textContent=R.epargne?"Objectif : "+argent(R.epargne,true,R)+(e?(e>=R.epargne?" · atteint ✓":" · reste "+argent(R.epargne-e,true,R)):""):"Aucun objectif fixé (page Budget)";
  var b=$("btnDonsPart");b.hidden=!base||d===obj;b.textContent="Mettre le don à "+part+" ("+argent(obj,true,R)+")";b.setAttribute("data-montant",String(obj));
}
function enregistrerRevenus(){
  var s=champMontant("fr-salaire"),a=champMontant("fr-autres"),dn=champMontant("fr-dons"),ep=champMontant("fr-epargne");
  if(isNaN(s)||isNaN(a)||isNaN(dn)||isNaN(ep)){dire("msgRevenus","Écrivez seulement des chiffres (sans signe moins).","err");return;}
  var R=finReglages(),M=finMois(finM.a,finM.m);M.salaire=s||0;M.autres=a||0;
  poserAuto(M,"dons",dn||0,R);poserAuto(M,"epargne",ep||0,R);ecrireFinMois(finM.a,finM.m,M);
  dire("msgRevenus","Revenus, don à Dieu et épargne de "+nomMoisFin()+" enregistrés.","ok");document.activeElement.blur&&document.activeElement.blur();afficherFinance();
}

/* ---------- Journal des dépenses ---------- */
function optionsCategories(sel,R,valeur){
  sel.textContent="";
  var grp={};
  R.categories.forEach(function(c){var g=FIN.TYPES[c.type];if(!grp[g]){grp[g]=el("optgroup",{label:g});}var o=el("option",{value:c.id},c.nom);grp[g].appendChild(o);});
  ["Dépenses courantes","Dons à Dieu","Épargne et projets"].forEach(function(g){if(grp[g])sel.appendChild(grp[g]);});
  if(valeur!==undefined)sel.value=valeur;
}
function remplirFormDepense(R){
  var J=FIN.joursDuMois(finM.a,finM.m),sj=$("d-jour"),v=sj.value,mc=finM.a===auj.getFullYear()&&finM.m===auj.getMonth()+1;
  sj.textContent="";
  for(var j=1;j<=J;j++){var d=new Date(finM.a,finM.m-1,j);sj.appendChild(el("option",{value:String(j)},JOURS_L[d.getDay()]+" "+j));}
  sj.value=v&&+v<=J?v:String(mc?auj.getDate():1);
  var cv=$("d-cat").value;optionsCategories($("d-cat"),R);
  var defaut=(R.categories.filter(function(c){return /nourriture/i.test(c.nom);})[0]||R.categories.filter(function(c){return c.type==="courante";})[0]||R.categories[0]).id;
  $("d-cat").value=cv&&R.categories.some(function(c){return c.id===cv;})?cv:defaut;
  var pv=$("d-paie").value,sp=$("d-paie");sp.textContent="";R.paiements.forEach(function(p){sp.appendChild(el("option",{value:p},p));});
  sp.value=pv&&R.paiements.indexOf(pv)>=0?pv:R.paiements[0];
  $("d-devise").textContent=R.devise;
}
function afficherDepenses(){
  var R=finReglages(),M=finMois(finM.a,finM.m);
  titres("Mes dépenses",nomMoisFin());
  Array.prototype.forEach.call(document.querySelectorAll(".fin-mois-nom"),function(b){b.textContent=nomMoisFin();});
  if(!depEnEdition)remplirFormDepense(R);
  var utilisees={};M.depenses.forEach(function(d){utilisees[d.cat||""]=1;});
  var f=$("dFiltres");f.textContent="";
  var tout=el("button",{type:"button",role:"tab","data-filtre-cat":"","aria-selected":String(!finFiltre)},"Toutes");f.appendChild(tout);
  R.categories.forEach(function(c){if(!utilisees[c.id])return;var b=el("button",{type:"button",role:"tab","data-filtre-cat":c.id,"aria-selected":String(finFiltre===c.id)}),i=el("i");i.style.background=FIN.couleurCategorie(R,c.id);b.appendChild(i);b.appendChild(document.createTextNode(c.nom));f.appendChild(b);});
  if(utilisees[""]){f.appendChild(el("button",{type:"button",role:"tab","data-filtre-cat":"-","aria-selected":String(finFiltre==="-")},"Non classé"));}
  f.hidden=M.depenses.length===0;
  var connues={};R.categories.forEach(function(c){connues[c.id]=1;});
  var liste=M.depenses.filter(function(d){return !finFiltre||(finFiltre==="-"?!connues[d.cat]:d.cat===finFiltre);});
  var tot=liste.reduce(function(x,d){return x+n0(d.montant);},0);
  $("dCompte").textContent=liste.length+" dépense"+(liste.length>1?"s":"")+(finFiltre?" (filtre)":"");$("dTotal").textContent=argent(tot,false,R);
  var parJour={};liste.forEach(function(d){(parJour[d.jour]=parJour[d.jour]||[]).push(d);});
  var jr=$("dJournal");jr.textContent="";
  if(!liste.length)jr.appendChild(el("p",{"class":"fin-vide"},"Aucune dépense pour "+nomMoisFin()+"."));
  Object.keys(parJour).map(Number).sort(function(x,y){return y-x;}).forEach(function(j){
    var d=new Date(finM.a,finM.m-1,j),g=el("div",{"class":"fin-jour-groupe"}),t=el("div",{"class":"fin-jour-tete"});
    t.appendChild(el("span",{},JOURS_L[d.getDay()]+" "+j+" "+MOIS[finM.m-1]));
    t.appendChild(el("b",{},argent(parJour[j].reduce(function(x,e){return x+n0(e.montant);},0),true,R)));g.appendChild(t);
    parJour[j].forEach(function(dp){g.appendChild(ligneDepense(dp,R,true));});jr.appendChild(g);
  });
}
function annulerEditionDepense(){depEnEdition="";$("titreFormDepense").textContent="Nouvelle dépense";$("btnDepense").querySelector("span").textContent="Ajouter";$("annulerDepense").hidden=true;$("d-montant").value="";$("d-desc").value="";$("formDepense").classList.remove("edition");}
function enregistrerDepense(){
  var v=champMontant("d-montant");
  if(!v){dire("msgDepense",isNaN(v)?"Le montant doit être un nombre positif.":"Indiquez le montant de la dépense.","err");$("d-montant").focus();return;}
  var M=finMois(finM.a,finM.m),o={jour:+$("d-jour").value,desc:$("d-desc").value.trim(),cat:$("d-cat").value,montant:v,paiement:$("d-paie").value};
  if(depEnEdition){M.depenses.forEach(function(d,i){if(d.id===depEnEdition){o.id=d.id;if(d.auto&&o.cat===d.cat)o.auto=d.auto;M.depenses[i]=o;}});}
  else{o.id="d"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);M.depenses.push(o);}
  ecrireFinMois(finM.a,finM.m,M);
  var R=finReglages();
  dire("msgDepense",(depEnEdition?"Dépense modifiée : ":"Ajouté : ")+(o.desc||"dépense")+" · "+argent(v,true,R),"ok");
  annulerEditionDepense();afficherDepenses();$("d-montant").focus();
}
function modifierDepense(id){
  var M=finMois(finM.a,finM.m),d=M.depenses.filter(function(x){return x.id===id;})[0];if(!d)return;
  depEnEdition=id;var R=finReglages();remplirFormDepense(R);
  $("d-montant").value=FIN.formater(d.montant,"");$("d-desc").value=d.desc||"";$("d-jour").value=String(d.jour);
  if(R.categories.some(function(c){return c.id===d.cat;}))$("d-cat").value=d.cat;
  if(d.paiement&&R.paiements.indexOf(d.paiement)<0)$("d-paie").appendChild(el("option",{value:d.paiement},d.paiement));
  if(d.paiement)$("d-paie").value=d.paiement;
  $("titreFormDepense").textContent="Modifier la dépense";$("btnDepense").querySelector("span").textContent="Enregistrer";$("annulerDepense").hidden=false;$("formDepense").classList.add("edition");
  dire("msgDepense","");$("formDepense").scrollIntoView({behavior:"smooth",block:"start"});$("d-montant").focus({preventScroll:true});
}
function supprimerDepense(id){
  var M=finMois(finM.a,finM.m),d=M.depenses.filter(function(x){return x.id===id;})[0];if(!d)return;
  confirmer("Supprimer cette dépense ?",(d.desc||"Dépense")+" · "+argent(d.montant,false)+" · "+d.jour+" "+MOIS[finM.m-1],"Supprimer").then(function(ok){
    if(!ok)return;M.depenses=M.depenses.filter(function(x){return x.id!==id;});ecrireFinMois(finM.a,finM.m,M);
    if(depEnEdition===id)annulerEditionDepense();dire("msgDepense","Dépense supprimée.","ok");afficherDepenses();
  });
}

/* ---------- Budgets ---------- */
var STATUTS={"OK":"ok","Atteint":"ok","Attention":"attention","En cours":"encours","Dépassé":"depasse","À faire":"afaire","–":"aucun"};
function rangeeBudget(boite,l,R){
  var d=el("div",{"class":"fin-budget"}),t=el("div",{"class":"fin-budget-tete"}),pt=el("span",{"class":"fin-point"});
  pt.style.background=l.id?FIN.couleurCategorie(R,l.id):"#B9C0D8";t.appendChild(pt);t.appendChild(el("b",{},l.nom));
  t.appendChild(el("span",{"class":"fin-statut "+(STATUTS[l.statut]||"aucun")},l.statut==="–"?"sans budget":l.statut));d.appendChild(t);
  var j=el("div",{"class":"fin-jauge"}),i=el("i",{"class":STATUTS[l.statut]||"aucun"});i.style.width=(l.objectif?Math.min(100,l.realise/l.objectif*100):l.realise?100:0)+"%";j.appendChild(i);d.appendChild(j);
  var p=el("div",{"class":"fin-budget-pied"});
  p.appendChild(el("span",{},argent(l.realise,true,R)+(l.objectif?" / "+argent(l.objectif,true,R):"")));
  p.appendChild(el("span",{},l.objectif?(l.reste>=0?"reste "+argent(l.reste,true,R):"+"+argent(-l.reste,true,R)+" au-delà"):pct(l.pctBase)+" des revenus"));
  d.appendChild(p);boite.appendChild(d);
}
function afficherBudgets(){
  var R=finReglages(),r=resumeFin();
  titres("Suivi des budgets",nomMoisFin());
  Array.prototype.forEach.call(document.querySelectorAll(".fin-mois-nom"),function(b){b.textContent=nomMoisFin();});
  jaugesFin($("bJauges"),r,R);
  var bd=$("bDons"),be=$("bEpargne"),bc=$("bCourantes");bd.textContent="";be.textContent="";bc.textContent="";
  r.lignes.filter(function(l){return l.type==="dons";}).concat(r.lignes.filter(function(l){return l.type==="offrandes";})).forEach(function(l){rangeeBudget(bd,l,R);});
  r.lignes.filter(function(l){return l.type==="epargne";}).concat(r.lignes.filter(function(l){return l.type==="projets";})).forEach(function(l){rangeeBudget(be,l,R);});
  r.lignes.filter(function(l){return l.type==="courante";}).forEach(function(l){rangeeBudget(bc,l,R);});
  if(r.nonClasse)rangeeBudget(bc,{id:"",nom:"Non classé",realise:r.nonClasse,objectif:0,reste:null,pctBase:r.base?r.nonClasse/r.base:0,statut:"–"},R);
  $("bDonsAide").textContent=String(R.partDons).replace(".",",")+" % "+(R.base==="salaire"?"du salaire":"des revenus");
  $("bDonsNote").textContent=r.objectifDons?"Total donné à Dieu : "+argent(r.donsDieu,false,R)+" ("+pct(r.pctDons)+"). "+(r.dons>=r.objectifDons?"Les "+String(R.partDons).replace(".",",")+" % sont atteints.":"Reste à donner : "+argent(r.resteADonner,false,R)+"."):"Saisissez vos revenus du mois pour calculer l'objectif.";
  $("bEpargneNote").textContent="Total épargne et projets : "+argent(r.epargne+r.projets,false,R)+(r.objectifEpargne?". "+(r.epargne>=r.objectifEpargne?"L'épargne du mois est atteinte.":"Reste à épargner : "+argent(r.resteAEpargner,false,R)+"."):".");
  $("bCourAide").textContent=r.budgetCourantes?argent(r.courantes+r.nonClasse,true,R)+" / "+argent(r.budgetCourantes,true,R):"";
}

/* ---------- Bilan de l'année ---------- */
function tuileBilan(boite,coul,ic,lib,val,sous){var t=el("div",{"class":"fin-tuile "+coul}),s=el("span",{"class":"fin-tic"});s.appendChild(icone(ic));t.appendChild(s);t.appendChild(el("small",{},lib));t.appendChild(el("b",{},val));t.appendChild(el("span",{"class":"fin-tsous"},sous||""));boite.appendChild(t);}
function afficherBilan(){
  var R=finReglages(),b=FIN.bilanAnnee(R,function(k){return lire("finance/mois/"+k);},finAn,auj);
  titres("Bilan "+finAn,"Revenus, dépenses, dons et épargne");$("bAnnee").textContent=String(finAn);
  var T=b.total,tu=$("bTuiles");tu.textContent="";
  tuileBilan(tu,"vert","arrow-down","Revenus",argent(T.revenus,true,R),b.mois.filter(function(m){return m.rempli;}).length+" mois suivis");
  tuileBilan(tu,"corail","receipt","Dépenses",argent(T.depenses,true,R),T.revenus?pct(T.depenses/T.revenus)+" des revenus":"");
  tuileBilan(tu,"jaune","heart","Dons à Dieu",argent(T.donsDieu,true,R),pct(T.pctDons)+" de la base");
  tuileBilan(tu,"indigo","piggy","Épargne",argent(T.epargne,true,R),T.revenus?pct(T.epargne/T.revenus)+" des revenus"+(T.objectifEpargne?" · objectif "+argent(T.objectifEpargne,true,R):""):T.objectifEpargne?"objectif "+argent(T.objectifEpargne,true,R):"");
  tuileBilan(tu,T.reste<0?"corail":"turquoise","wallet","Reste cumulé",argent(T.reste,true,R),"projets : "+argent(T.projets,true,R)+(T.revenus?" ("+pct(T.projets/T.revenus)+")":""));
  var mx=1;b.mois.forEach(function(m){mx=Math.max(mx,m.revenus,m.depenses,m.donsDieu,m.epargne+m.projets);});
  var actifM=finAn===auj.getFullYear()?auj.getMonth():-1,bb=$("bBarres");bb.textContent="";
  b.mois.forEach(function(m,i){
    var c=el("div",{"class":"sy-groupe"+(i===actifM?" actif":""),title:m.nom+" : revenus "+argent(m.revenus,true,R)+", sorties "+argent(m.totalSorties,true,R)}),g=el("div",{"class":"sy-groupe-barres"});
    [[m.revenus,"#2FB866"],[m.depenses,"#F2546A"],[m.donsDieu,"#FFC21A"],[m.epargne+m.projets,"#5A4FCF"]].forEach(function(x){var t=el("i");t.style.height=(x[0]/mx*100)+"%";t.style.background=x[1];g.appendChild(t);});
    c.appendChild(g);c.appendChild(el("span",{},MOIS_C[m.mois-1].replace(".","")));bb.appendChild(c);
  });
  graphe($("bCourbe"),[{valeurs:b.mois.map(function(m){return m.revenus;}),couleur:"#2FB866"},{valeurs:b.mois.map(function(m){return m.totalSorties;}),couleur:"#F2546A"},{valeurs:b.mois.map(function(m){return m.donsDieu;}),couleur:"#FFC21A"}],
    b.mois.map(function(m){return MOIS_C[m.mois-1].replace(".","");}),actifM,true);
  var pa=[{v:T.depenses,lib:"Dépenses",c:"#F2546A"},{v:T.donsDieu,lib:"Dons à Dieu",c:"#FFC21A"},{v:T.epargne,lib:"Épargne",c:"#5A4FCF"},{v:T.projets,lib:"Projets",c:"#12A89A"},{v:Math.max(0,T.reste),lib:"Reste",c:"#9BD3F5"}].filter(function(p){return p.v>0;});
  var sa=pa.reduce(function(x,p){return x+p.v;},0);
  donutFin($("bDonut"),pa,nombre(sa),R.devise);
  $("bcRevenus").textContent=argent(T.revenus,true,R);$("bcPct").textContent=pct(T.pctDons);
  $("bcMois").textContent=String(b.mois.filter(function(m){return m.rempli;}).length);$("bcReste").textContent=argent(T.reste,true,R);
  legendeFin($("bLegende"),pa,sa,"Rien de noté pour "+finAn+".");
  var t=$("bTable");t.textContent="";
  var th=el("tr");["Mois","Revenus","Dépenses","Dons à Dieu","% dons","Épargne","Projets","Reste"].forEach(function(x){th.appendChild(el("th",{},x));});var thead=el("thead");thead.appendChild(th);t.appendChild(thead);
  var tb=el("tbody");
  b.mois.forEach(function(m){var tr=el("tr",{"class":m.rempli?"":"vide"});tr.appendChild(el("th",{},m.nom));
    [m.revenus,m.depenses,m.donsDieu].forEach(function(v){tr.appendChild(el("td",{},m.rempli?nombre(v):"–"));});
    tr.appendChild(el("td",{},m.rempli?pct(m.pctDons):"–"));
    [m.epargne,m.projets].forEach(function(v){tr.appendChild(el("td",{},m.rempli?nombre(v):"–"));});
    tr.appendChild(el("td",{"class":m.rempli&&m.reste<0?"neg":""},m.rempli?nombre(m.reste):"–"));tb.appendChild(tr);});
  t.appendChild(tb);
  var tf=el("tfoot"),tr=el("tr");tr.appendChild(el("th",{},"Total"));
  [T.revenus,T.depenses,T.donsDieu].forEach(function(v){tr.appendChild(el("td",{},nombre(v)));});
  tr.appendChild(el("td",{},pct(T.pctDons)));[T.epargne,T.projets].forEach(function(v){tr.appendChild(el("td",{},nombre(v)));});
  tr.appendChild(el("td",{"class":T.reste<0?"neg":""},nombre(T.reste)));tf.appendChild(tr);t.appendChild(tf);
  var bc=$("bCats");bc.textContent="";
  var cats=b.categories.filter(function(c){return c.total>0;}).sort(function(x,y){return y.total-x.total;});
  if(!cats.length)bc.appendChild(el("p",{"class":"fin-vide"},"Aucune dépense pour "+finAn+"."));
  var mc=cats.length?cats[0].total:1;
  cats.forEach(function(c){var r=el("div",{"class":"fin-cat"}),tt=el("div",{"class":"fin-cat-tete"});tt.appendChild(el("span",{},c.nom));tt.appendChild(el("b",{},argent(c.total,true,R)));tt.appendChild(el("small",{},pct(c.part)));r.appendChild(tt);
    var j=el("div",{"class":"fin-jauge"}),i=el("i");i.style.width=(c.total/mc*100)+"%";i.style.background=c.id?FIN.couleurCategorie(R,c.id):"#B9C0D8";j.appendChild(i);r.appendChild(j);bc.appendChild(r);});
}

/* ---------- Budget (réglages des finances) ---------- */
function afficherFinReglages(){
  titres("Budget","Dons, épargne, catégories et budgets");
  if(!reglagesEdition)reglagesEdition=JSON.parse(JSON.stringify(finReglages()));
  var R=reglagesEdition;
  if(!$("formFinReglages").contains(document.activeElement)){
    $("r-part").value=String(R.partDons).replace(".",",");$("r-base").value=R.base;$("r-epargne").value=R.epargne?FIN.formater(R.epargne,""):"";$("r-devise").value=R.devise;
  }
  dessinerCategoriesEdit();dessinerPaiements();
}
function dessinerCategoriesEdit(){
  var R=reglagesEdition,b=$("rCategories");b.textContent="";
  R.categories.forEach(function(c,i){
    var l=el("div",{"class":"fin-cat-ligne"}),pt=el("span",{"class":"fin-point"});pt.style.background=FIN.couleurCategorie(R,c.id);l.appendChild(pt);
    var n=el("input",{type:"text",value:c.nom,maxlength:"40","aria-label":"Nom de la catégorie","data-cat-nom":String(i)});l.appendChild(n);
    if(c.type==="dons"||c.type==="epargne"){l.appendChild(el("span",{"class":"fin-auto"},c.type==="dons"?String(R.partDons).replace(".",",")+" % auto":"objectif ci-dessus"));}
    else l.appendChild(el("input",{type:"text",inputmode:"numeric",value:c.budget?FIN.formater(c.budget,""):"",placeholder:"Budget","aria-label":"Budget de "+c.nom,"data-cat-budget":String(i)}));
    if(c.type==="courante"){var x=el("button",{type:"button","class":"fin-mini rouge","data-cat-suppr":String(i),"aria-label":"Retirer la catégorie "+c.nom});x.appendChild(icone("trash"));l.appendChild(x);}
    else l.appendChild(el("span",{"class":"fin-type",title:"Catégorie spéciale"},c.type==="offrandes"?"Dons":c.type==="projets"?"Projet":c.type==="dons"?"Dîme":"Épargne"));
    b.appendChild(l);
  });
}
function dessinerPaiements(){
  var b=$("rPaiements");b.textContent="";
  reglagesEdition.paiements.forEach(function(p,i){var s=el("span",{"class":"fin-puce"},p),x=el("button",{type:"button","data-paie-suppr":String(i),"aria-label":"Retirer "+p});x.appendChild(icone("x"));s.appendChild(x);b.appendChild(s);});
}
function lireChampsReglages(){
  var R=reglagesEdition;
  Array.prototype.forEach.call($("rCategories").querySelectorAll("[data-cat-nom]"),function(i){var v=i.value.trim();if(v)R.categories[+i.getAttribute("data-cat-nom")].nom=v;});
  var mauvais=false;
  Array.prototype.forEach.call($("rCategories").querySelectorAll("[data-cat-budget]"),function(i){var v=FIN.lireMontant(i.value);if(isNaN(v))mauvais=true;else R.categories[+i.getAttribute("data-cat-budget")].budget=v||0;});
  return !mauvais;
}
function enregistrerFinReglages(){
  var R=reglagesEdition,okCats=lireChampsReglages(),part=Number(String($("r-part").value).replace(",",".").replace(/\s|%/g,"")),ep=FIN.lireMontant($("r-epargne").value);
  if(!okCats){dire("msgFinReglages","Un budget n'est pas un nombre valable.","err");return;}
  if(!isFinite(part)||part<0||part>100){dire("msgFinReglages","La part des dons doit être un pourcentage entre 0 et 100.","err");$("r-part").focus();return;}
  if(isNaN(ep)){dire("msgFinReglages","L'épargne doit être un montant positif.","err");$("r-epargne").focus();return;}
  R.partDons=part;R.base=$("r-base").value;R.epargne=ep||0;R.devise=$("r-devise").value.trim()||"FCFA";
  ecrire("finance/reglages",FIN.reglages(R));reglagesEdition=null;
  dire("msgFinReglages","Budget enregistré.","ok");afficherFinReglages();
}
function importerExcel(entree){
  var f=entree.files&&entree.files[0];entree.value="";if(!f)return;
  if(!/\.xlsx$/i.test(f.name)){dire("msgImport","Choisissez un fichier Excel .xlsx.","err");return;}
  dire("msgImport","Lecture du fichier…");
  f.arrayBuffer().then(function(buf){return JSZip.loadAsync(buf);}).then(function(zip){
    var noms=Object.keys(zip.files).filter(function(n){return /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n);});
    return Promise.all(noms.map(function(n){return zip.file(n).async("string");})).then(function(t){var o={};noms.forEach(function(n,i){o[n]=t[i];});return FIN.lireClasseur(o,auj);});
  }).then(function(res){
    var cles=Object.keys(res.mois).sort(),noms=cles.map(function(k){return MOIS[+k.slice(5)-1].toLowerCase();});
    var existe=cles.filter(function(k){return finMois(+k.slice(0,4),+k.slice(5)).depenses.length;}).length;
    return confirmer("Importer ce fichier ?",res.reglages.categories.length+" catégories, "+res.nbDepenses+" dépenses ("+(noms.join(", ")||"aucun mois")+" "+res.annee+")."+(existe?" Les mois déjà remplis seront remplacés.":""),"Importer").then(function(ok){
      if(!ok){dire("msgImport","Import annulé.");return;}
      ecrire("finance/reglages",res.reglages);
      cles.forEach(function(k){ecrireFinMois(+k.slice(0,4),+k.slice(5),res.mois[k]);});
      reglagesEdition=null;if(cles.length){finM={a:+cles[cles.length-1].slice(0,4),m:+cles[cles.length-1].slice(5)};finAn=finM.a;}
      dire("msgImport","Import réussi : "+res.nbDepenses+" dépenses et vos réglages ont été repris.","ok");afficherFinReglages();
    });
  }).catch(function(e){dire("msgImport","Ce fichier n'a pas pu être lu : "+(e&&e.message||e),"err");});
}
function brancherFinances(){
  document.addEventListener("click",function(e){
    var b=e.target.closest("[data-fin-mois]");if(b){decalerFinMois(+b.getAttribute("data-fin-mois"));return;}
    b=e.target.closest("[data-fin-an]");if(b){finAn+=+b.getAttribute("data-fin-an");afficherBilan();return;}
  });
  $("formRevenus").addEventListener("submit",function(e){e.preventDefault();enregistrerRevenus();});
  ["fr-salaire","fr-autres","fr-dons","fr-epargne"].forEach(function(id){$(id).addEventListener("input",majAidesRevenus);});
  $("btnDonsPart").addEventListener("click",function(){$("fr-dons").value=FIN.formater(+this.getAttribute("data-montant"),"");majAidesRevenus();$("fr-dons").focus();});
  $("fabDepense").onclick=function(){location.hash="#depenses";setTimeout(function(){$("d-montant").focus();},60);};
  $("formDepense").addEventListener("submit",function(e){e.preventDefault();enregistrerDepense();});
  $("annulerDepense").onclick=function(){annulerEditionDepense();dire("msgDepense","");};
  $("dJournal").addEventListener("click",function(e){var b=e.target.closest("[data-modifier]");if(b){modifierDepense(b.getAttribute("data-modifier"));return;}b=e.target.closest("[data-supprimer]");if(b)supprimerDepense(b.getAttribute("data-supprimer"));});
  $("dFiltres").addEventListener("click",function(e){var b=e.target.closest("[data-filtre-cat]");if(!b)return;finFiltre=b.getAttribute("data-filtre-cat");afficherDepenses();});
  $("formFinReglages").addEventListener("submit",function(e){e.preventDefault();enregistrerFinReglages();});
  $("rCategories").addEventListener("click",function(e){var b=e.target.closest("[data-cat-suppr]");if(!b)return;lireChampsReglages();
    var i=+b.getAttribute("data-cat-suppr"),c=reglagesEdition.categories[i];
    confirmer("Retirer « "+c.nom+" » ?","Les dépenses déjà notées dans cette catégorie passeront en « Non classé ». N'oubliez pas d'enregistrer.","Retirer").then(function(ok){if(ok){reglagesEdition.categories.splice(i,1);dessinerCategoriesEdit();dire("msgFinReglages","Catégorie retirée : pensez à enregistrer.");}});});
  $("btnNouvelleCat").onclick=function(){lireChampsReglages();var n=$("r-nouvelle").value.trim(),v=FIN.lireMontant($("r-nouvelleBudget").value);
    if(!n){dire("msgFinReglages","Donnez un nom à la nouvelle catégorie.","err");$("r-nouvelle").focus();return;}
    if(isNaN(v)){dire("msgFinReglages","Le budget doit être un montant positif.","err");return;}
    if(reglagesEdition.categories.some(function(c){return c.nom.toLowerCase()===n.toLowerCase();})){dire("msgFinReglages","Cette catégorie existe déjà.","err");return;}
    var C=reglagesEdition.categories,pos=C.length;C.forEach(function(c,i){if(c.type==="courante")pos=i+1;});
    C.splice(pos,0,{id:FIN.nouvelId(C,"c"),nom:n,type:"courante",budget:v||0});
    $("r-nouvelle").value="";$("r-nouvelleBudget").value="";dessinerCategoriesEdit();dire("msgFinReglages","« "+n+" » ajoutée : pensez à enregistrer.");};
  $("rPaiements").addEventListener("click",function(e){var b=e.target.closest("[data-paie-suppr]");if(!b)return;if(reglagesEdition.paiements.length<2){dire("msgFinReglages","Gardez au moins un moyen de paiement.","err");return;}
    lireChampsReglages();reglagesEdition.paiements.splice(+b.getAttribute("data-paie-suppr"),1);dessinerPaiements();});
  $("btnPaiement").onclick=function(){var p=$("r-paiement").value.trim();if(!p)return;lireChampsReglages();if(reglagesEdition.paiements.indexOf(p)<0)reglagesEdition.paiements.push(p);$("r-paiement").value="";dessinerPaiements();};
  $("fichierExcel").addEventListener("change",function(){importerExcel(this);});
}

var VUES_PLUS={priere:1,evangelisation:1,jeune:1,assemblee:1,formation:1};
var ESP=self.Espaces.creer({$:$,icone:icone,confirmer:confirmer,lire:lire,ecrire:ecrire,titres:titres,MOIS_C:MOIS_C,JOURS_L:JOURS_L,JOURS:JOURS,
  nomAssemblee:function(){return (profil||{}).assemblee||"";},vueActuelle:function(){return vueActuelle;}});
/* Messages, notifications (cloche) et annonces du dirigeant : web/liens.js. */
var LI=self.Liens.creer({C:C,$:$,icone:icone,confirmer:confirmer,titres:titres,MOIS:MOIS,MOIS_C:MOIS_C,couleurDe:couleurDe,dateLongue:dateLongue,
  enLigne:function(){return enLigne;},vueActuelle:function(){return vueActuelle;},
  aller:function(v){if(location.hash==="#"+v)route();else location.hash="#"+v;},
  rafraichir:function(){rafraichirVue();},
  traduire:function(s){return self.I18N?I18N.t(s):s;},
  monAssemblee:function(){return !!(serveur.profil&&serveur.profil.assemblee_id);},
  estDirigeant:function(){return !!(profil&&profil.role==="responsable"&&serveur.profil&&serveur.profil.assemblee_id);}});
Array.prototype.forEach.call(document.querySelectorAll(".cloche"),function(b){b.addEventListener("click",function(e){e.stopPropagation();LI.basculer();});});
var VUES={messages:"vueMessages",priere:"vuePriere",evangelisation:"vueEvangelisation",jeune:"vueJeune",assemblee:"vueAssemblee",formation:"vueFormation",guide:"vueGuide",bible:"vueBible",choix:"vueChoix",finance:"vueFinance",depenses:"vueDepenses",budgets:"vueBudgets",bilan:"vueBilan",finreglages:"vueFinReglages",synthese:"vueSynthese",jour:"vueJour",semaine:"vueSemaine",mois:"vueMois",profil:"vueProfil",suivi:"vueSuivi",
  connexion:"vueConnexion",mdp:"vueMdp",chargement:"vueChargement",accueil:"vueAccueil",bienvenue:"vueBienvenue"};
var AUTH={connexion:1,mdp:1,chargement:1,accueil:1,bienvenue:1,inscription:1};
var vueActuelle="";
function titres(t,sous){$("titreVue").textContent=t;$("pastille").textContent=sous||"";}
function route(){
  viderSaisie();
  var h=(location.hash||"#choix").slice(1),m=/^apercu-(semaine|mois|autre)$/.exec(h),etape=etapeAccueil();
  if(h==="guide")m=null;
  else if(lienRecuperation&&C.session())h="mdp";
  else if(etape==="connexion"){
    /* Sans session : la page d'accueil, sauf si l'on demande un formulaire (ou qu'on est déjà venu). */
    var deja=false;try{deja=!!localStorage.getItem("crs:dejaConnecte");}catch(e){}
    if(h==="inscription"){montrerFormConnexion("inscription");h="connexion";}
    else if(h==="connexion"){if(vueActuelle!=="connexion")montrerFormConnexion("connexion");}
    else if(h==="bienvenue"||!deja){h="bienvenue";}
    else h="connexion";
    m=null;
  }
  else if(etape==="chargement"){h=etape;m=null;}
  else if(etape==="profil"){h="profil";m=null;}
  else if(etape==="identite"){h="accueil";m=null;}
  else if(etape==="assemblee"||etape==="faiseur"){if(h!=="profil")h="accueil";m=null;}
  else if(AUTH[h])h="choix";
  if(h==="suivi"&&!suiviPermis())h="jour";
  if(m){afficherApercu(m[1]);return;}
  if(!VUES[h])h="choix";
  if(h!=="finreglages")reglagesEdition=null;
  var change=vueActuelle!==h;vueActuelle=h;
  $("apercu").hidden=true;$("page").hidden=false;
  document.body.classList.toggle("auth",!!AUTH[h]||etape==="profil");
  document.body.classList.toggle("bienvenue",h==="bienvenue");
  document.body.setAttribute("data-vue",h);
  document.body.classList.toggle("espace-finance",!!VUES_FIN[h]);
  document.body.classList.toggle("espace-choix",h==="choix");
  document.body.classList.toggle("espace-plus",!!VUES_PLUS[h]);
  document.body.classList.toggle("hors-session",h==="guide"&&etape==="connexion");
  Object.keys(VUES).forEach(function(k){$(VUES[k]).hidden=k!==h;});
  Array.prototype.forEach.call(document.querySelectorAll("[data-aller]"),function(b){
    if(b.closest(".lateral nav,.onglets-bas")){if(b.getAttribute("data-aller")===h)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}
  });
  if(change){var v=$(VUES[h]);v.classList.remove("entree");void v.offsetWidth;v.classList.add("entree");window.scrollTo(0,0);}
  majIdentite();
  rafraichirVue();
}
function rafraichirVue(){
  var h=vueActuelle;setTimeout(majChrono,0);
  if(h==="profil")afficherProfil();
  else if(h==="semaine")afficherSemaine();
  else if(h==="mois")afficherMois();
  else if(h==="suivi")afficherSuivi();
  else if(h==="accueil")afficherAccueil(etapeAccueil());
  else if(h==="guide")titres("Guide d'utilisation","");
  else if(h==="connexion")titres("Connexion","");
  else if(h==="bienvenue")titres("Bienvenue","");
  else if(h==="chargement"||h==="mdp")titres("Mon compte","");
  else if(h==="jour")afficherJour();
  else if(h==="bible"&&self.BIBLE){montrerOngletBible();if(ongletBible==="lire")BIBLE.afficher();else titres("Plan de lecture","");}
  else if(h==="synthese")afficherSynthese();
  else if(h==="choix")afficherChoix();
  else if(h==="finance")afficherFinance();
  else if(h==="depenses")afficherDepenses();
  else if(h==="budgets")afficherBudgets();
  else if(h==="bilan")afficherBilan();
  else if(h==="finreglages")afficherFinReglages();
  else if(h==="messages")LI.afficher();
  else if(VUES_PLUS[h]){ESP.afficher(h);if(h==="assemblee")LI.carteAnnonces($("ep-assemblee"));}
}

/* ---------- Branchements ---------- */
construireJour();
$("chronoStop").onclick=function(){arreterChrono();};
$("chronoAller").onclick=function(){var c=chronoEnCours();if(c){var p=c.jour.split("-");allerAuJour(new Date(+p[0],+p[1]-1,+p[2]));}location.hash="#jour";route();};
brancherFinances();
$("btnObjectifs").onclick=function(){remplirObjectifs();$("formObjectifs").hidden=false;$("btnObjectifs").hidden=true;dire("msgObjectifs","");$("o-priere").focus();};
$("annulerObjectifs").onclick=function(){$("formObjectifs").hidden=true;$("btnObjectifs").hidden=false;dire("msgObjectifs","");};
$("objectifsDefaut").onclick=function(){var o=RP.OBJECTIFS;$("o-priere").value=enHhmm(o.priereParJour);$("o-chap").value=o.chapitresParJour;$("o-rdqd").value=o.rdqdParSemaine;$("o-groupe").value=enHhmm(o.groupeParSemaine);$("o-jeune").value=o.jeuneParSemaine;};
$("objBibleUtiliser").onclick=function(){var b=maBible();if(b.parJour)$("o-chap").value=b.parJour;};
$("formObjectifs").addEventListener("submit",function(e){e.preventDefault();enregistrerObjectifs();});
["partager"].forEach(function(c){$({partager:"pdfPartager"}[c]).addEventListener("click",function(){partagerPdf(c);});});
$("syPeriode").addEventListener("click",function(e){var b=e.target.closest("[data-periode]");if(!b)return;synth.periode=b.getAttribute("data-periode");afficherSynthese();});
$("syPrec").onclick=function(){decalerSynthese(-1);};$("sySuiv").onclick=function(){decalerSynthese(1);};
$("syAuj").onclick=function(){synth.ref=new Date(auj);afficherSynthese();};
["fichierPhoto","fichierPhoto2"].forEach(function(id){$(id).addEventListener("change",function(){changerPhoto(this);});});
$("retirerPhoto").onclick=retirerPhoto;
$("btnModifierInfos").onclick=function(){editionInfos=true;afficherProfil();$("formProfil").scrollIntoView({behavior:"smooth",block:"start"});$("p-nom").focus({preventScroll:true});};
$("annulerInfos").onclick=function(){editionInfos=false;afficherProfil();};
$("mBarres").addEventListener("click",ouvrirJour);
listeChamps("livres","l-",4,"input","Livre");listeChamps("besoins","b-",5,"textarea","Besoin");
$("ongletConnexion").onclick=function(){montrerFormConnexion("connexion");};
$("ongletInscription").onclick=function(){montrerFormConnexion("inscription");};
$("versOubli").onclick=function(){$("o-email").value=$("c-email").value;montrerFormConnexion("oubli");};
$("retourConnexion").onclick=function(){montrerFormConnexion("connexion");};
$("formConnexion").addEventListener("submit",function(e){e.preventDefault();seConnecter();});
$("formInscription").addEventListener("submit",function(e){e.preventDefault();creerCompte();});
$("formOubli").addEventListener("submit",function(e){e.preventDefault();demanderLien();});
$("formMdp").addEventListener("submit",function(e){e.preventDefault();enregistrerNouveauMdp();});
Array.prototype.forEach.call(document.querySelectorAll("[data-oeil]"),function(b){
  b.addEventListener("click",function(){
    var i=$(b.getAttribute("data-oeil")),voir=i.type==="password";i.type=voir?"text":"password";
    b.querySelector("use").setAttribute("href",voir?"#i-oeil-barre":"#i-oeil");
    b.setAttribute("aria-label",voir?"Masquer le mot de passe":"Afficher le mot de passe");
  });
});
$("i-mdp").addEventListener("input",function(){majForceMdp(this.value);});
/* Google : sur Android, la page s'ouvre dans le navigateur du téléphone (Google refuse les vues intégrées)
   puis revient dans l'application par l'adresse ci.compterendu.spirituel://connexion. */
var RETOUR_ANDROID="ci.compterendu.spirituel://connexion";
function avecGoogle(msgId){
  if(!C.actif){dire(msgId,"L'application n'est pas reliée à un serveur.","err");return;}
  try{localStorage.setItem("crs:dejaConnecte","1");localStorage.removeItem("crs:sessionTemporaire");}catch(e){}
  var retour=natif?RETOUR_ANDROID:(C.urlSite||(location.origin+location.pathname));
  dire(msgId,"Ouverture de Google…");
  location.href=C.adresseGoogle(retour);
}
$("googleInscription").addEventListener("click",function(){avecGoogle("msgInscription");});
$("googleConnexion").addEventListener("click",function(){avecGoogle("msgConnexion");});
$("etapeIdentite").addEventListener("submit",function(e){e.preventDefault();
  var d={nom:$("g-nom").value.trim().toUpperCase(),prenoms:$("g-prenoms").value.trim(),contact:$("g-contact").value.trim(),zone:$("g-zone").value.trim()};
  if(!d.nom||!d.prenoms||!d.contact||!d.zone){dire("msgIdentite","Remplissez les quatre champs.","err");return;}
  var b=this.querySelector("button[type=submit]");
  occuper(b,C.majProfil(d).then(function(){return chargerCompte();})).then(function(){dire("msgIdentite","");route();},function(err){dire("msgIdentite",err.message,"err");});
});
construireHeros();
if(self.I18N)I18N.brancher();
/* La Bible : « J'ai lu ce chapitre » ajoute 1 à « Chapitres lus » du jour. */
if(self.BIBLE)BIBLE.brancher({titres:titres,ajouterChapitre:function(){
  var k=cleJour(new Date()),d=lire("jours/"+k)||{};d.chapitres=n0(d.chapitres)+1;d.maj=new Date().toISOString();
  if(!essayer("msgJour",function(){ecrire("jours/"+k,d);}))return false;
  try{signalerNatif(k,d);}catch(e){}return true;}});
/* ---------- Bible : plan de lecture (toute la Bible en 1, 2, 3, 4 ou 6 mois) ----------
   Le plan est gardé sur l'appareil (« bible/plan ») : { mois, ordre, debut: "AAAA-MM-JJ", lus: { n° du jour: "AAAA-MM-JJ" } }.
   Cocher un jour ajoute ses chapitres aux « Chapitres lus » du jour où on le coche (et les retire si on décoche). */
var ongletBible="lire",planChoix={mois:3,ordre:"at"};
function montrerOngletBible(){
  Array.prototype.forEach.call($("bibleOnglets").querySelectorAll("button"),function(b){b.setAttribute("aria-selected",String(b.getAttribute("data-onglet")===ongletBible));});
  $("bibleLecture").hidden=ongletBible!=="lire";$("biblePlan").hidden=ongletBible!=="plan";
  if(ongletBible==="plan")dessinerPlan();
}
function lirePlan(){var p=lire("bible/plan");return p&&p.mois&&p.debut?p:null;}
function dateDeCle(k){var t=k.split("-");return new Date(+t[0],+t[1]-1,+t[2],12);}
function calculPlan(p){return RP.planBible(p.mois,dateDeCle(p.debut),p.ordre);}
function dateCourtePlan(d){return JOURS[d.getDay()]+" "+d.getDate()+" "+MOIS[d.getMonth()];}
/* Les chapitres d'un jour : « Genèse 1–13 », un morceau par livre. */
function lecturesJour(j){
  var b=el("span",{"class":"pl-lectures"});
  j.parties.forEach(function(x){var s=el("span",{"class":"pl-partie"});s.appendChild(el("b",{},x.nom));s.appendChild(document.createTextNode(" "+(x.de===x.a?x.de:x.de+"–"+x.a)));b.appendChild(s);});
  return b;
}
function ouvrirLecture(j){var x=j.parties[0];ongletBible="lire";montrerOngletBible();BIBLE.ouvrirA(x.livre,x.de-1);if(location.hash==="#bible")BIBLE.afficher();else location.hash="#bible";}
/* Ajoute (ou retire) des chapitres aux « Chapitres lus » d'une journée. */
function compterChapitres(k,n){
  var d=lire("jours/"+k)||{};d.chapitres=Math.max(0,n0(d.chapitres)+n);d.maj=new Date().toISOString();
  ecrire("jours/"+k,d);try{signalerNatif(k,d);}catch(e){}
}
function cocherJour(i,j){
  var p=lirePlan();if(!p)return;p.lus=p.lus||{};
  if(p.lus[i]){compterChapitres(p.lus[i],-j.nb);delete p.lus[i];}
  else{var k=cleJour(new Date());p.lus[i]=k;compterChapitres(k,j.nb);}
  ecrireLocal("bible/plan",p);dessinerPlan();
}
function ligneJour(P,p,j,i,iAuj){
  var lu=!!(p.lus||{})[i],l=el("div",{"class":"pl-jour"+(lu?" lu":"")+(i===iAuj?" auj":"")+(!lu&&i<iAuj?" retard":"")});
  var c=el("button",{"class":"pl-coche",type:"button","aria-pressed":String(lu),"aria-label":lu?"Lu":"Marquer comme lu"});c.appendChild(icone("check"));c.onclick=function(){cocherJour(i,j);};l.appendChild(c);
  var t=el("div",{"class":"pl-texte"}),h=el("div",{"class":"pl-tete"});
  h.appendChild(el("span",{"class":"pl-num"},"Jour "+(i+1)));h.appendChild(el("span",{"class":"pl-date"},dateCourtePlan(j.date)));
  h.appendChild(el("span",{"class":"pl-nb"},j.nb+" chap."));t.appendChild(h);t.appendChild(lecturesJour(j));l.appendChild(t);
  var o=el("button",{"class":"btn-rond pl-lire",type:"button","aria-label":"Lire",title:"Lire"});o.appendChild(icone("book-open"));o.onclick=function(){ouvrirLecture(j);};l.appendChild(o);
  return l;
}
function dessinerPlan(){
  var boite=$("biblePlan"),p=lirePlan();boite.textContent="";
  if(!p){dessinerChoixPlan(boite);return;}
  var P=calculPlan(p),n=P.jours.length,lus=p.lus||{},nLus=0,chLus=0;
  P.jours.forEach(function(j,i){if(lus[i]){nLus++;chLus+=j.nb;}});
  var iAuj=Math.round((dateDeCle(cleJour(auj))-P.debut)/864e5),fini=nLus===n;
  var enRetard=P.jours.filter(function(j,i){return i<Math.min(iAuj,n)&&!lus[i];}).length;
  /* Résumé */
  var r=el("div",{"class":"carte pl-resume"}),tt=el("div",{"class":"panneau-titre",style:"padding:0"}),pic=el("span",{"class":"pic petit violet"});pic.appendChild(icone("calendar"));tt.appendChild(pic);
  var tx=el("div");tx.appendChild(el("h2",{},"La Bible en "+p.mois+" mois"));
  tx.appendChild(el("p",{"class":"aide"},"Du "+P.debut.getDate()+" "+MOIS[P.debut.getMonth()]+" "+P.debut.getFullYear()+" au "+P.fin.getDate()+" "+MOIS[P.fin.getMonth()]+" "+P.fin.getFullYear()));
  tx.appendChild(el("p",{"class":"aide"},p.ordre==="nt"?"Nouveau Testament d'abord":"Ancien Testament d'abord"));
  tt.appendChild(tx);r.appendChild(tt);
  var hb=el("div",{"class":"pl-chiffres"});
  [[nLus+" / "+n,"jours lus"],[chLus+" / "+P.total,"chapitres lus"],[Math.round(chLus/P.total*100)+" %","de la Bible"]].forEach(function(x){var d=el("div");d.appendChild(el("b",{},x[0]));d.appendChild(el("span",{},x[1]));hb.appendChild(d);});
  r.appendChild(hb);
  var br=el("div",{"class":"ba-barre"}),bi=el("i",{"class":fini?"ok":enRetard?"retard":""});bi.style.width=(chLus/P.total*100).toFixed(1)+"%";br.appendChild(bi);
  if(iAuj>=0&&iAuj<n){var m=el("span",{title:"Où il faudrait être aujourd'hui"});m.style.left=(P.jours[iAuj].de/P.total*100).toFixed(1)+"%";br.appendChild(m);}
  r.appendChild(br);
  r.appendChild(el("p",{"class":"ba-message"},fini?"Plan terminé : toute la Bible est lue ! Gloire à Dieu.":
    iAuj<0?"Le plan commence le "+P.debut.getDate()+" "+MOIS[P.debut.getMonth()]+".":
    enRetard?"En retard de "+enRetard+" jour"+(enRetard>1?"s":"")+" : rattrapez les lectures en rouge.":
    iAuj>=n?"La durée du plan est passée : terminez les jours qui restent.":"Vous êtes à jour. Continuez !"));
  boite.appendChild(r);
  /* Aujourd'hui */
  if(!fini&&iAuj>=0&&iAuj<n){
    var a=el("div",{"class":"carte pl-aujourdhui"}),j=P.jours[iAuj];
    a.appendChild(el("h2",{},"Lecture d'aujourd'hui"));
    a.appendChild(ligneJour(P,p,j,iAuj,iAuj));
    boite.appendChild(a);
  }
  /* À rattraper */
  var retard=[];P.jours.forEach(function(j,i){if(i<Math.min(iAuj,n)&&!lus[i])retard.push(i);});
  if(retard.length){var rr=el("div",{"class":"carte"});rr.appendChild(el("h2",{},"À rattraper"));retard.forEach(function(i){rr.appendChild(ligneJour(P,p,P.jours[i],i,iAuj));});boite.appendChild(rr);}
  /* Tout le plan, par mois */
  var tout=el("details",{"class":"carte pl-tout"}),sm=el("summary",{},"Voir tout le plan ("+n+" jours)");tout.appendChild(sm);
  var moisCourant=-1;
  P.jours.forEach(function(j,i){
    var mm=j.date.getFullYear()*12+j.date.getMonth();
    if(mm!==moisCourant){moisCourant=mm;tout.appendChild(el("h3",{"class":"pl-mois"},maj(MOIS[j.date.getMonth()])+" "+j.date.getFullYear()));}
    tout.appendChild(ligneJour(P,p,j,i,iAuj));
  });
  boite.appendChild(tout);
  /* Changer de plan */
  var ch=el("div",{"class":"actions pl-actions"}),bc=el("button",{"class":"btn",type:"button"});bc.appendChild(icone("settings"));bc.appendChild(document.createTextNode("Changer de plan"));
  bc.onclick=function(){if(confirm((self.I18N?I18N.t:String)("Arrêter ce plan et en choisir un autre ? Les chapitres déjà comptés dans vos journées restent comptés.")))
    {localStorage.removeItem(racine()+"bible/plan");dessinerPlan();}};
  ch.appendChild(bc);boite.appendChild(ch);
}
function dessinerChoixPlan(boite){
  var c=el("div",{"class":"carte pl-choix"}),tt=el("div",{"class":"panneau-titre",style:"padding:0"}),pic=el("span",{"class":"pic petit violet"});pic.appendChild(icone("calendar"));tt.appendChild(pic);
  var tx=el("div");tx.appendChild(el("h2",{},"Plan de lecture de la Bible"));
  tx.appendChild(el("p",{"class":"aide"},"Choisissez en combien de temps lire toute la Bible (1 189 chapitres). L'application répartit les chapitres jour par jour et vous indique la lecture de chaque jour."));
  tt.appendChild(tx);c.appendChild(tt);
  var debut=el("input",{type:"date",value:cleJour(auj)}),g=el("div",{"class":"pl-durees",role:"radiogroup","aria-label":"Durée du plan"});
  function majDurees(){
    g.textContent="";var d=debut.value?dateDeCle(debut.value):auj;
    [1,2,3,4,6].forEach(function(m){
      var P=RP.planBible(m,d,"at"),moy=Math.round(P.total/P.jours.length),b=el("button",{type:"button",role:"radio","aria-checked":String(planChoix.mois===m),"class":"pl-duree"});
      b.appendChild(el("b",{},m+" mois"));b.appendChild(el("span",{},"environ "+moy+" chapitres par jour"));b.appendChild(el("small",{},P.jours.length+" jours"));
      b.onclick=function(){planChoix.mois=m;majDurees();};g.appendChild(b);});
  }
  majDurees();debut.onchange=majDurees;
  c.appendChild(el("h3",{"class":"pl-etiquette"},"Durée"));c.appendChild(g);
  c.appendChild(el("h3",{"class":"pl-etiquette"},"Ordre de lecture"));
  var o=el("div",{"class":"segments",role:"radiogroup"});
  [["at","Ancien Testament d'abord"],["nt","Nouveau Testament d'abord"]].forEach(function(x){var b=el("button",{type:"button",role:"radio","aria-checked":String(planChoix.ordre===x[0])},x[1]);
    b.onclick=function(){planChoix.ordre=x[0];Array.prototype.forEach.call(o.children,function(y){y.setAttribute("aria-checked",String(y===b));});};o.appendChild(b);});
  c.appendChild(o);
  var ld=el("label",{"class":"champ"},"Date de début");ld.appendChild(debut);c.appendChild(ld);
  var act=el("div",{"class":"actions"}),go=el("button",{"class":"btn vert",type:"button"});go.appendChild(icone("check"));go.appendChild(document.createTextNode("Commencer ce plan"));
  go.onclick=function(){ecrireLocal("bible/plan",{mois:planChoix.mois,ordre:planChoix.ordre,debut:debut.value||cleJour(auj),lus:{}});dessinerPlan();};
  act.appendChild(go);c.appendChild(act);boite.appendChild(c);
}
$("bibleOnglets").addEventListener("click",function(e){var b=e.target.closest("[data-onglet]");if(!b)return;ongletBible=b.getAttribute("data-onglet");montrerOngletBible();
  if(ongletBible==="lire")BIBLE.afficher();else titres("Plan de lecture","");});
/* Le verset de l'accueil s'ouvre dans la Bible. */
(function(){var REFS=[[39,5,33],[51,4,17],[58,3,8],[18,118,105],[19,2,9]],v=document.querySelector(".choix-verset");if(!v||!self.BIBLE)return;
  v.style.cursor="pointer";v.setAttribute("role","link");
  v.addEventListener("click",function(){var r=REFS[numVerset]||REFS[0];ongletBible="lire";BIBLE.ouvrirA(r[0],r[1],r[2]);location.hash="#bible";});})();
Array.prototype.forEach.call(document.querySelectorAll(".entete-langue"),function(l){l.setAttribute("data-l",(document.documentElement.lang||"fr").slice(0,2).toUpperCase());});
/* Style des pages d'accueil (choisi sur l'accueil) : « bois » (par défaut) ou « dieu », gardé sur l'appareil. */
(function(){
  var boutons=document.querySelectorAll("[data-accueil]");if(!boutons.length)return;
  function actuel(){var v="aurore";try{v=localStorage.getItem("crs:accueil")||"aurore";}catch(e){}return v==="dieu"||v==="bois"?v:"aurore";}
  function marquer(){var a=actuel();Array.prototype.forEach.call(boutons,function(b){b.setAttribute("aria-checked",b.getAttribute("data-accueil")===a?"true":"false");});}
  Array.prototype.forEach.call(boutons,function(b){b.addEventListener("click",function(){
    var v=b.getAttribute("data-accueil");try{if(v==="aurore")localStorage.removeItem("crs:accueil");else localStorage.setItem("crs:accueil",v);}catch(e){}
    document.documentElement.classList.toggle("accueil-dieu",v==="dieu");document.documentElement.classList.toggle("accueil-aurore",v==="aurore");marquer();
    if(vueActuelle==="choix"&&typeof ajusterChoix==="function"){ajusterChoix();setTimeout(ajusterChoix,350);}});});
  marquer();
})();
/* Liens internes de la page d'accueil : défilement doux, sans changer de vue. */
Array.prototype.forEach.call(document.querySelectorAll("[data-defiler]"),function(a){
  a.addEventListener("click",function(e){e.preventDefault();var c=document.querySelector(a.getAttribute("href"));if(c&&c.tagName==="DETAILS")c.open=true;if(c)c.scrollIntoView({behavior:"smooth",block:"start"});});
});
try{montrerFormConnexion(localStorage.getItem("crs:dejaConnecte")?"connexion":"inscription");}catch(e){montrerFormConnexion("inscription");}
Array.prototype.forEach.call(document.querySelectorAll("[data-copier]"),function(b){
  b.addEventListener("click",function(){
    var t=$(b.getAttribute("data-copier")).textContent,fait=function(){var ancien=b.lastChild.textContent;b.lastChild.textContent="Copié ✓";setTimeout(function(){b.lastChild.textContent=ancien;},1800);};
    try{navigator.clipboard.writeText(t).then(fait,function(){});}catch(e){}
  });
});
$("reessayerChargement").onclick=function(){$("reessayerChargement").hidden=true;dire("msgChargement","Récupération de votre profil.");demarrerSession();};
$("deconnexionChargement").onclick=function(){C.deconnecter();};
$("formRejoindre").addEventListener("submit",function(e){e.preventDefault();apresAssemblee(C.assemblee.rejoindre($("a-code").value.trim().toUpperCase()),"msgRejoindre");});
$("formCreerAssemblee").addEventListener("submit",function(e){e.preventDefault();apresAssemblee(C.assemblee.creer($("a-nom").value.trim(),$("a-zone").value.trim()),"msgCreerAssemblee").then(function(){if(profil.code)location.hash="#suivi";});});
$("formSansAssemblee").addEventListener("submit",function(e){e.preventDefault();var n=$("a-nomLibre").value.trim();if(!n)return;
  apresAssemblee(C.majProfil({assemblee_nom:n}),"msgSansAssemblee");});
$("etapeFaiseur").addEventListener("submit",function(e){e.preventDefault();
  var c=choixFaiseurAccueil==="libre"?($("f-libre").value.trim()?{faiseur_id:null,faiseur_nom:$("f-libre").value.trim()}:null):(choixFaiseurAccueil?{faiseur_id:choixFaiseurAccueil,faiseur_nom:""}:null);
  if(!c){dire("msgFaiseur","Choisissez votre faiseur de disciple, ou « Plus tard ».","err");return;}
  apresAssemblee(C.majProfil(c),"msgFaiseur");});
$("faiseurPlusTard").onclick=function(){ecrireLocal("reglages/faiseurPlusTard",true);location.hash="#choix";route();};
$("formProfil").addEventListener("submit",function(e){e.preventDefault();enregistrerProfil();});
$("btnCodeFaiseur").onclick=function(){choisirFaiseurParCode("f-code","msgFaiseur","btnCodeFaiseur",function(){location.hash="#choix";route();});};
$("btnCodeFaiseurProfil").onclick=function(){choisirFaiseurParCode("pf-code","msgFaiseurProfil","btnCodeFaiseurProfil",function(){afficherProfil();});};
$("nouveauCodeFaiseur").onclick=function(){
  confirmer("Remplacer mon code de faiseur","L'ancien code ne fonctionnera plus. Les disciples déjà liés à vous le restent.","Remplacer").then(function(ok){
    if(!ok)return;occuper($("nouveauCodeFaiseur"),C.faiseur.changerCode()).then(function(c){$("monCodeFaiseur").textContent=c;dire("msgCodeFaiseur","Nouveau code créé.","ok");},function(e){dire("msgCodeFaiseur",e.message,"err");});});
};
$("btnFaiseurProfil").onclick=function(){var c=lireChoixFaiseur("pf-choix","pf-libre")||{faiseur_id:null,faiseur_nom:""};
  dire("msgFaiseurProfil","Enregistrement…");
  C.majProfil(c).then(function(){return chargerCompte();}).then(function(){afficherProfil();dire("msgFaiseurProfil","Enregistré","ok");},function(e){dire("msgFaiseurProfil",e.message,"err");});};
$("formChangerAssemblee").addEventListener("submit",function(e){e.preventDefault();var code=$("pa-code").value.trim().toUpperCase();if(code.length<8){dire("msgAssemblee","Le code compte 8 caractères.","err");return;}
  confirmer("Changer d'assemblée","Votre faiseur de disciple actuel ne verra plus vos comptes rendus. Vous en choisirez un dans la nouvelle assemblée.","Rejoindre").then(function(ok){
    if(ok)apresAssemblee(C.assemblee.rejoindre(code),"msgAssemblee").then(function(){$("pa-code").value="";});});});
$("quitterAssemblee").onclick=function(){confirmer("Quitter l'assemblée","Votre faiseur de disciple et les dirigeants ne verront plus vos comptes rendus.","Quitter").then(function(ok){
  if(ok)apresAssemblee(C.assemblee.quitter(),"msgAssemblee");});};
$("nouveauCode").onclick=function(){confirmer("Remplacer le code","L'ancien code ne fonctionnera plus. Les membres déjà inscrits restent dans l'assemblée.","Remplacer").then(function(ok){
  if(ok)apresAssemblee(C.assemblee.changerCode(),"msgAssemblee");});};
$("formNouveauMdp").addEventListener("submit",function(e){e.preventDefault();var m=$("pm-mdp").value;
  if(m.length<MIN_MDP){dire("msgCompte","Le mot de passe doit faire "+MIN_MDP+" caractères au moins.","err");return;}
  C.changerMotDePasse(m).then(function(){$("pm-mdp").value="";dire("msgCompte","Mot de passe changé","ok");},function(e2){dire("msgCompte",e2.message,"err");});});
$("btnDeconnexion").onclick=function(){
  var n=C.enAttente();
  (n?confirmer("Se déconnecter",n+" saisie"+(n>1?"s":"")+" n'"+(n>1?"ont":"a")+" pas encore été envoyée"+(n>1?"s":"")+". Elle"+(n>1?"s resteront":" restera")+" sur cet appareil et partir"+(n>1?"ont":"a")+" à la prochaine connexion.","Se déconnecter"):Promise.resolve(true))
  .then(function(ok){if(ok){C.deconnecter();}});
};
$("btnSupprimerCompte").onclick=function(){
  confirmer("Supprimer mon compte","Votre compte et toutes vos saisies en ligne seront effacés définitivement. Créez d'abord une sauvegarde si vous voulez garder une copie.","Supprimer définitivement").then(function(ok){
    if(!ok)return;
    var r=racine();
    C.supprimerCompte().then(function(){
      try{for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);if(k.indexOf(r)===0)localStorage.removeItem(k);}}catch(e){}
      profil=null;route();
    },function(e){dire("msgCompte",e.message,"err");});
  });
};
$("btnImporter").onclick=importer;
$("btnIgnorerImport").onclick=function(){ecrireLocal("reglages/importTraite",{le:new Date().toISOString(),n:0});majImport();};
/* Saisie de la journée : boutons − / + et enregistrement automatique après une courte pause. */
$("formJour").addEventListener("click",function(e){
  if(gererRubriques(e))return;
  var ch=e.target.closest("[data-chrono]");if(ch){demarrerChrono(ch.getAttribute("data-chrono"),ch.getAttribute("data-nom"));return;}
  var b=e.target.closest("button[data-pas]");if(!b)return;
  var i=b.parentNode.querySelector("input"),pas=Number(b.getAttribute("data-pas"));
  if(i.classList.contains("duree")){var mn=versMinutes(i.value);i.value=enHhmm((isFinite(mn)&&mn?mn:0)+pas);}
  else i.value=String(Math.max(0,(Number(i.value)||0)+pas));
  i.dispatchEvent(new Event("input",{bubbles:true}));
});
$("formJour").addEventListener("keydown",function(e){
  if(e.key==="Enter"&&e.target.closest(".ajout-rubrique")){e.preventDefault();var b=e.target.closest(".ajout-rubrique").querySelector("[data-ajouter]");if(b)b.click();}
});
$("formJour").addEventListener("input",function(e){
  if(e.target.closest(".ajout-rubrique"))return;
  formSale=true;majBarres(lireForm());dessinerBande();dire("msgJour","Enregistrement…");
  clearTimeout(minuterieJour);minuterieJour=setTimeout(enregistrerJour,1200);
});
/* En quittant un champ de durée, on l'écrit au propre en hh:mm (ou on le signale s'il est illisible). */
$("formJour").addEventListener("focusout",function(e){
  var i=e.target;if(!i.classList||!i.classList.contains("duree"))return;
  var mn=versMinutes(i.value);
  if(mn===null){i.classList.remove("faux");return;}
  if(!isFinite(mn)){i.classList.add("faux");dire("msgJour","Écrivez la durée en heures:minutes, par exemple 01:30.","err");return;}
  i.classList.remove("faux");i.value=enHhmm(mn);
});
$("formJour").addEventListener("change",function(e){if(e.target.type==="checkbox"||e.target.type==="time"){clearTimeout(minuterieJour);minuterieJour=setTimeout(enregistrerJour,300);}});
$("formJour").addEventListener("submit",function(e){e.preventDefault();enregistrerJour();});
$("formSemaine").addEventListener("submit",function(e){e.preventDefault();enregistrerSemaine();});
$("formInfos").addEventListener("submit",function(e){e.preventDefault();enregistrerInfos();});
$("jPrec").onclick=function(){decalerJour(-1);};$("jSuiv").onclick=function(){decalerJour(1);};
$("jAuj").onclick=function(){allerAuJour(auj);route();};
$("sPrec").onclick=function(){var d=new Date(jour);d.setDate(d.getDate()-7);allerAuJour(d);afficherSemaine();};
$("sSuiv").onclick=function(){var d=new Date(jour);d.setDate(d.getDate()+7);allerAuJour(d);afficherSemaine();};
$("mPrec").onclick=function(){vueM.m--;if(vueM.m<1){vueM.m=12;vueM.a--;}afficherMois();};
$("mSuiv").onclick=function(){vueM.m++;if(vueM.m>12){vueM.m=1;vueM.a++;}afficherMois();};
$("suPrec").onclick=function(){decalerSuivi(-1);};
$("suSuiv").onclick=function(){decalerSuivi(1);};
$("suAuj").onclick=function(){suivi.jour=new Date(auj);afficherSuivi();};
Array.prototype.forEach.call($("suPeriode").querySelectorAll("button"),function(b){b.onclick=function(){suivi.periode=b.getAttribute("data-periode");afficherSuivi();};});
Array.prototype.forEach.call($("filtreSuivi").querySelectorAll("button"),function(b){b.onclick=function(){suivi.filtre=b.getAttribute("data-filtre");afficherSuivi();};});
$("m-revenu").addEventListener("input",function(){majDons(-1);});
$("ajouterDon").onclick=function(){if(donsCourants.length<XL.NB_DONS){donsCourants.push({nom:"",pct:null,montant:null});dessinerDons();$("d-nom"+(donsCourants.length-1)).focus();}};
$("btnPdfSemaine").onclick=function(){enregistrerSemaine();location.hash="#apercu-semaine";};
$("btnPdfMois").onclick=function(){if(enregistrerInfos())location.hash="#apercu-mois";};
$("btnXl").onclick=function(){if(enregistrerInfos())exporter();};
$("btnXlSemaine").onclick=exporterSemaine;
$("apercuExcel").onclick=excelApercu;
$("apercuImprimer").onclick=function(){imprimer();};
$("btnRapportFinMois").onclick=function(){rapportFin(false);};
$("btnRapportFinAn").onclick=function(){rapportFin(true);};
$("btnXlFinMois").onclick=function(){excelFin(false);};
$("btnXlFinAn").onclick=function(){excelFin(true);};
$("fermerApercu").onclick=function(){history.back();};
$("btnImprimer").onclick=imprimer;
$("btnSauver").onclick=sauvegarder;
$("fichierSauvegarde").addEventListener("change",function(){if(this.files&&this.files[0])restaurer(this.files[0]);this.value="";});
$("bande").addEventListener("click",ouvrirJour);$("listeSemaine").addEventListener("click",ouvrirJour);$("calMois").addEventListener("click",ouvrirJour);
Array.prototype.forEach.call(document.querySelectorAll("[data-vers]"),function(b){
  b.addEventListener("click",function(){
    var s=$(b.getAttribute("data-vers"));s.scrollIntoView({behavior:"smooth",block:"center"});
    var i=s.querySelector("input");if(i)i.focus({preventScroll:true});
  });
});
Array.prototype.forEach.call(document.querySelectorAll("[data-aller]"),function(b){
  b.addEventListener("click",function(){
    var v=b.getAttribute("data-aller");
    if(v==="mois")vueM={a:jour.getFullYear(),m:jour.getMonth()+1};
    if(v==="suivi")suivi.jour=new Date(jour);
    if(v==="synthese")synth.ref=new Date(auj);
    if(location.hash==="#"+v)route();else location.hash="#"+v;
  });
});
window.addEventListener("hashchange",route);
window.addEventListener("resize",function(){if(!$("apercu").hidden)ajusterApercu();});
window.addEventListener("pagehide",viderSaisie);
document.addEventListener("visibilitychange",function(){if(document.visibilityState==="hidden")viderSaisie();});

/* ---------- Démarrage ---------- */
if(natif)initRappels();
if(enLigne){
  /* « Rester connecté » décoché : la session se ferme quand l'application ou le navigateur est fermé. */
  try{if(C.session()&&localStorage.getItem("crs:sessionTemporaire")&&!sessionStorage.getItem("crs:ouvert"))C.deconnecter();}catch(e){}
  C.ecouter(function(evt){
    if(evt==="deconnecte"){LI.arreter();profil=null;serveur={profil:null,assemblee:null,membres:[],charge:false};
      montrerFormConnexion("connexion");dire("msgConnexion","Vous êtes déconnecté.");location.hash="#connexion";route();}
    else if(evt==="attente")majEtatSynchro();
  });
  var lien=C.lireLienEmail(location.hash);
  if(lien){
    history.replaceState(null,"",location.pathname+location.search+"#jour");
    if(lien.type==="erreur"){dire("msgLien",lien.message,"err");history.replaceState(null,"",location.pathname+location.search+"#connexion");}
    else if(lien.type==="recuperation")lienRecuperation=true;
  }
  window.addEventListener("online",function(){synchroniser();});
  window.addEventListener("offline",function(){majEtatSynchro();});
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")synchroniser();});
  setInterval(function(){if(document.visibilityState==="visible")synchroniser();},5*60*1000);
  if(C.session())demarrerSession();else route();
}else{
  route();
}
if(!natif&&!window.SANS_SW&&"serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost")){navigator.serviceWorker.register("sw.js").catch(function(){});}
})();
