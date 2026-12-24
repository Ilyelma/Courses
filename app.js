import {
  UNITES, unitePrix, nettoyer, trouver, sansAccents, nouvelId, lireNombre, analyserSaisie, total,
  formaterQte, grouper, texteListe, creerArticle, terminerCourse, racheter, normaliser,
} from './logique.js';

const VERSION = '2.0';
const CLE = 'courses-v2';
const ANCIENNE_CLE = 'liste-de-courses'; // Lue une fois puis laissée intacte, en secours.
const $ = id => document.getElementById(id);

let etat, onglet = 'liste', filtre = '', enEdition, minuterie, verrou, versionPrete = false;

/* ---------- Enregistrement ---------- */

function charger() {
  for (const cle of [CLE, ANCIENNE_CLE]) {
    const texte = localStorage.getItem(cle);
    if (texte === null) continue;
    let lu = null;
    try { lu = normaliser(JSON.parse(texte)); } catch { /* traité ci-dessous */ }
    if (lu) return lu;
    localStorage.setItem(`${cle}-illisible`, texte);
    dire('La liste enregistrée est illisible. Une copie a été gardée ; importez votre dernière sauvegarde.');
  }
  return normaliser([]);
}

function enregistrer() {
  try {
    localStorage.setItem(CLE, JSON.stringify(etat));
    return true;
  } catch {
    dire('Enregistrement impossible. Exportez une sauvegarde pour ne rien perdre.');
    return false;
  }
}

// Toute modification passe par ici. Avec « annulable », le message propose de revenir en arrière.
function modifier(action, message = '', annulable = false) {
  const avant = annulable && JSON.stringify(etat);
  action();
  dire(message, annulable ? 'Annuler' : '', () => {
    etat = JSON.parse(avant);
    dire('');
    enregistrer();
    afficher();
  });
  enregistrer();
  afficher();
}

function dire(texte, libelle = '', action) {
  clearTimeout(minuterie);
  $('message').hidden = !texte;
  $('texte-message').textContent = texte;
  $('action-message').hidden = !libelle;
  $('action-message').textContent = libelle;
  $('action-message').onclick = action;
  if (texte) minuterie = setTimeout(() => versionPrete ? annoncerVersion() : dire(''), 7000);
}

/* ---------- Outils d'affichage ---------- */

function el(balise, props = {}, ...enfants) {
  const { data, aria, ...reste } = props;
  const e = Object.assign(document.createElement(balise), balise === 'button' ? { type: 'button' } : {}, reste);
  Object.assign(e.dataset, data);
  for (const [k, v] of Object.entries(aria ?? {})) e.setAttribute(`aria-${k}`, v);
  e.append(...enfants.filter(x => x !== null && x !== ''));
  return e;
}

const argent = n => `${n.toLocaleString('fr', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${etat.reglages.devise}`;
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const nombre = n => n === null ? '' : String(n).replace('.', ',');
const nomMagasin = id => etat.magasins.find(m => m.id === id)?.nom ?? '';
const remplir = (select, options, valeur) => {
  select.replaceChildren(...options.map(([value, texte]) => el('option', { value }, texte)));
  select.value = valeur;
};
const optionsRayons = () => [...etat.rayons.map(r => [r.id, r.nom]), ['', 'Autres']];
const optionsMagasins = () => [['', 'Aucun'], ...etat.magasins.map(m => [m.id, m.nom])];

// Un article sans magasin peut s'acheter partout : il reste visible sous chaque filtre.
const visibles = () => etat.articles.filter(a => a.dansListe && (!filtre || !a.magasin || a.magasin === filtre));

/* ---------- Écrans ---------- */

const TITRES = { liste: 'Liste', articles: 'Articles', historique: 'Historique', reglages: 'Réglages' };

function afficher() {
  if (!etat.magasins.some(m => m.id === filtre)) filtre = '';
  const systemeSombre = matchMedia('(prefers-color-scheme: dark)').matches;
  const sombre = etat.reglages.theme === 'auto' ? systemeSombre : etat.reglages.theme === 'sombre';
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair';
  document.documentElement.toggleAttribute('data-grand', etat.reglages.grand);
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = sombre ? '#000000' : '#ffffff';

  $('titre').textContent = TITRES[onglet];
  $('ajout').hidden = onglet !== 'liste';
  $('partager').hidden = onglet !== 'liste' || !visibles().some(a => !a.coche);
  $('recherche').hidden = onglet !== 'articles';
  for (const b of document.querySelectorAll('[data-onglet]')) {
    if (b.dataset.onglet === onglet) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  suggerer();

  const focus = $('ecran').contains(document.activeElement) && document.activeElement.dataset.focus;
  const ouverts = new Set([...document.querySelectorAll('details[open]')].map(d => d.dataset.id));
  $('ecran').className = onglet;
  $('ecran').replaceChildren(...ECRANS[onglet]());
  for (const d of document.querySelectorAll('details')) d.open = ouverts.has(d.dataset.id);
  if (focus) $('ecran').querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  garderEveille();
}

function ligne(article, coche, basculer) {
  const dansListe = onglet === 'liste';
  const prix = article.prix === null ? '' : `${argent(article.prix)}${article.unite ? ` / ${unitePrix(article.unite)}` : ''}`;
  const details = [article.note, !filtre && nomMagasin(article.magasin), prix].filter(Boolean).join(', ');
  return el('li', { className: dansListe && coche ? 'coche' : '', data: { id: article.id } },
    el('label', {},
      el('input', { type: 'checkbox', checked: coche, onchange: basculer, data: { focus: `coche-${article.id}` } }),
      el('span', {}, article.nom, details && el('small', {}, details)),
      formaterQte(article) && el('span', { className: 'qte' }, formaterQte(article))),
    el('button', { className: 'nu', onclick: () => ouvrirEdition(article), aria: { label: `Modifier ${article.nom}` }, data: { focus: `modifier-${article.id}` } }, '⋯'));
}

const panneau = (nom, nombre, rayon) => el('h2', { className: rayon === undefined ? 'panneau neutre' : 'panneau', data: rayon === undefined ? {} : { rayon } }, el('span', {}, nom), el('span', {}, String(nombre)));

const parRayons = (articles, creer) => grouper(articles, etat.rayons)
  .flatMap(g => [panneau(g.rayon.nom, g.articles.length, g.rayon.id), el('ul', { className: 'lignes' }, ...g.articles.map(creer))]);

const ECRANS = {
  liste() {
    const articles = visibles();
    const coches = articles.filter(a => a.coche);
    const restants = articles.filter(a => !a.coche);
    const creer = a => ligne(a, a.coche, e => modifier(() => { a.coche = e.target.checked; }));
    const contenu = [];

    if (etat.magasins.length) {
      contenu.push(el('div', { className: 'puces', role: 'group', aria: { label: 'Magasin' } },
        ...[{ id: '', nom: 'Tous' }, ...etat.magasins].map(m => el('button', {
          onclick: () => { filtre = m.id; afficher(); }, aria: { pressed: m.id === filtre }, data: { focus: `filtre-${m.id}` },
        }, m.nom))));
    }

    if (!articles.length) {
      const connus = etat.articles.length > 0;
      contenu.push(el('div', { className: 'vide' },
        el('p', {}, connus ? 'La liste est vide' : 'Ajoutez votre premier article'),
        connus ? el('button', { onclick: () => aller('articles') }, 'Choisir dans mes articles') : ''));
      return contenu;
    }

    const prevu = total(articles);
    const { budget } = etat.reglages;
    contenu.push(el('div', { className: 'etat' },
      el('div', {}, el('strong', {}, `${coches.length} sur ${articles.length}`),
        prevu === null ? '' : el('span', {}, `Panier ${argent(total(coches) ?? 0)}, prévu ${argent(prevu)}`)),
      el('progress', { max: articles.length, value: coches.length, aria: { label: 'Avancement' } }),
      budget && prevu > budget ? el('p', { className: 'alerte' }, `Budget dépassé de ${argent(prevu - budget)}`) : ''));

    if (etat.reglages.parRayon) contenu.push(...parRayons(restants, creer));
    else if (restants.length) contenu.push(el('ul', { className: 'lignes' }, ...restants.map(creer)));

    if (coches.length) {
      contenu.push(panneau('Dans le panier', coches.length), el('ul', { className: 'lignes' }, ...coches.map(creer)),
        el('div', { className: 'actions' }, el('button', { className: 'principal', onclick: ouvrirFin }, 'Terminer la course')));
    }
    return contenu;
  },

  articles() {
    const cherche = sansAccents(nettoyer($('recherche').value));
    const articles = etat.articles.filter(a => sansAccents(a.nom).includes(cherche)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    if (!articles.length) {
      const nom = nettoyer($('recherche').value);
      return [el('div', { className: 'vide' },
        el('p', {}, nom ? `Aucun article ne correspond à « ${nom} »` : 'Les articles ajoutés à la liste sont gardés ici'),
        nom ? el('button', { onclick: () => { $('recherche').value = ''; ajouter(nom); } }, 'L’ajouter à la liste') : '')];
    }
    const absents = articles.filter(a => !a.dansListe);
    return [
      el('p', {}, 'Cochez les articles à mettre dans la liste.'),
      ...parRayons(articles, a => ligne(a, a.dansListe, e => modifier(() => { a.dansListe = e.target.checked; a.coche = false; }))),
      el('div', { className: 'actions' }, el('button', {
        disabled: !absents.length,
        onclick: () => modifier(() => { for (const a of absents) a.dansListe = true; }, `${pluriel(absents.length, 'article')} dans la liste`, true),
      }, 'Tout mettre dans la liste')),
    ];
  },

  historique() {
    if (!etat.historique.length) return [el('p', { className: 'vide' }, 'Vos courses terminées apparaîtront ici')];
    const mois = new Map();
    for (const c of [...etat.historique].sort((a, b) => b.date - a.date)) {
      const cle = new Date(c.date).toLocaleDateString('fr', { month: 'long', year: 'numeric' });
      mois.set(cle, [...mois.get(cle) ?? [], c]);
    }
    return [...mois].flatMap(([nom, courses]) => {
      const depense = courses.reduce((s, c) => s + (c.total ?? 0), 0);
      return [
        el('h2', { className: 'mois' }, el('span', {}, nom[0].toUpperCase() + nom.slice(1)), depense ? el('span', {}, argent(depense)) : ''),
        ...courses.map(c => el('details', { data: { id: c.id } },
          el('summary', {},
            el('span', {}, new Date(c.date).toLocaleDateString('fr', { weekday: 'long', day: 'numeric', month: 'long' }),
              el('small', {}, [c.magasin, pluriel(c.articles.length, 'article')].filter(Boolean).join(', '))),
            c.total === null ? '' : el('strong', {}, argent(c.total))),
          el('ul', {}, ...c.articles.map(a => el('li', {}, [a.nom, formaterQte(a)].filter(Boolean).join(', ')))),
          el('div', { className: 'actions' },
            el('button', { onclick: () => modifier(() => racheter(etat, c), 'Articles remis dans la liste', true) }, 'Racheter'),
            el('button', {
              className: 'danger',
              onclick: () => modifier(() => { etat.historique = etat.historique.filter(x => x !== c); }, 'Course supprimée', true),
            }, 'Supprimer')))),
      ];
    });
  },

  reglages() {
    const r = etat.reglages;
    const interrupteur = (texte, cle) => el('label', { className: 'option' }, el('span', {}, texte),
      el('input', { type: 'checkbox', checked: r[cle], onchange: e => modifier(() => { r[cle] = e.target.checked; }), data: { focus: cle } }));
    const theme = el('select', { onchange: e => modifier(() => { r.theme = e.target.value; }), data: { focus: 'theme' } });
    remplir(theme, [['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']], r.theme);
    // Sans réafficher : le bouton touché pour quitter le champ disparaîtrait avant de réagir.
    const texte = (libelle, valeur, changer, plus = {}) => el('label', { className: 'option' }, el('span', {}, libelle),
      el('input', { type: 'text', value: valeur, autocomplete: 'off', onchange: e => { e.target.value = changer(e.target.value); enregistrer(); }, ...plus }));

    return [
      el('section', {}, el('h2', {}, 'Affichage'),
        el('label', { className: 'option' }, el('span', {}, 'Thème'), theme),
        interrupteur('Texte plus grand', 'grand'),
        interrupteur('Classer la liste par rayon', 'parRayon'),
        'wakeLock' in navigator ? interrupteur('Garder l’écran allumé sur la liste', 'eveille') : ''),
      el('section', {}, el('h2', {}, 'Prix'),
        texte('Devise', r.devise, v => r.devise = nettoyer(v).slice(0, 5) || 'DH'),
        texte('Budget par course', nombre(r.budget), v => {
          r.budget = lireNombre(v);
          if (nettoyer(v) && !r.budget) dire('Le budget doit être un nombre supérieur à 0');
          return nombre(r.budget);
        }, { inputMode: 'decimal', placeholder: 'Aucun' })),
      gerer('Rayons', 'rayons', 'rayon', 'Dans l’ordre de votre parcours au magasin.'),
      gerer('Magasins', 'magasins', 'magasin', 'Pour filtrer la liste selon l’endroit où vous êtes.'),
      el('section', {}, el('h2', {}, 'Sauvegarde'),
        el('p', {}, 'Vos données restent sur cet appareil. Exportez-les de temps en temps pour ne pas les perdre.'),
        el('div', { className: 'actions' },
          el('button', { onclick: exporter }, 'Exporter'),
          el('button', { onclick: importer }, 'Importer'))),
      el('p', {}, `Version ${VERSION}`),
    ];
  },
};

// Rayons et magasins : renommer, déplacer, supprimer, ajouter.
function gerer(titre, liste, champ, aide) {
  const elements = etat[liste];
  const deplacer = (i, pas) => modifier(() => { elements.splice(i + pas, 0, ...elements.splice(i, 1)); });
  const nouveau = el('input', { type: 'text', placeholder: `Nouveau ${champ}`, autocomplete: 'off', aria: { label: `Nouveau ${champ}` }, data: { focus: `nouveau-${champ}` } });
  return el('section', {}, el('h2', {}, titre), el('p', {}, aide),
    ...elements.map((x, i) => el('div', { className: 'rangee', data: champ === 'rayon' ? { rayon: x.id } : {} },
      champ === 'rayon' ? el('span', { className: 'couleur' }) : '',
      el('input', {
        type: 'text', value: x.nom, autocomplete: 'off', aria: { label: `Nom du ${champ}` },
        onchange: e => {
          const nom = nettoyer(e.target.value);
          const pris = trouver(elements.filter(y => y !== x), nom);
          if (pris) dire(`« ${pris.nom} » existe déjà`);
          else if (nom) x.nom = nom;
          e.target.value = x.nom;
          enregistrer();
        },
      }),
      el('button', { disabled: i === 0, onclick: () => deplacer(i, -1), aria: { label: `Monter ${x.nom}` }, data: { focus: `monter-${x.id}` } }, '↑'),
      el('button', { disabled: i === elements.length - 1, onclick: () => deplacer(i, 1), aria: { label: `Descendre ${x.nom}` }, data: { focus: `descendre-${x.id}` } }, '↓'),
      el('button', {
        className: 'danger', aria: { label: `Supprimer ${x.nom}` },
        onclick: () => modifier(() => {
          elements.splice(i, 1);
          for (const a of etat.articles) if (a[champ] === x.id) a[champ] = '';
        }, `« ${x.nom} » supprimé`, true),
      }, '✕'))),
    el('form', {
      className: 'rangee',
      onsubmit: e => {
        e.preventDefault();
        const nom = nettoyer(nouveau.value);
        if (!nom) return;
        const pris = trouver(elements, nom);
        if (pris) return dire(`« ${pris.nom} » existe déjà`);
        modifier(() => elements.push({ id: nouvelId(), nom }));
      },
    }, nouveau, el('button', { type: 'submit', className: 'principal' }, 'Ajouter')));
}

function aller(vers) {
  onglet = vers;
  $('recherche').value = '';
  afficher();
  scrollTo(0, 0);
}

/* ---------- Ajouter ---------- */

function signaler(article) {
  const li = $('ecran').querySelector(`[data-id="${CSS.escape(article.id)}"]`);
  if (!li) return;
  li.scrollIntoView({ block: 'center' });
  li.classList.add('signale');
  li.onanimationend = () => li.classList.remove('signale');
}

function ajouter(saisie) {
  const { nom, qte, unite } = analyserSaisie(saisie);
  if (!nom) return;
  onglet = 'liste';
  let article = trouver(etat.articles, nom);
  const dejaLa = article?.dansListe;
  modifier(() => {
    if (!article) {
      article = creerArticle(nom, etat.rayons, { magasin: filtre });
      etat.articles.push(article);
    } else if (!dejaLa) {
      Object.assign(article, { dansListe: true, coche: false });
    }
    if (qte) Object.assign(article, { qte, unite });
  }, dejaLa ? `« ${article.nom} » est déjà dans ${article.coche ? 'le panier' : 'la liste'}` : '');
  if (filtre && article.magasin && article.magasin !== filtre) {
    filtre = '';
    afficher();
  }
  signaler(article);
}

function suggerer() {
  const cherche = sansAccents(analyserSaisie($('champ').value).nom);
  const connus = onglet === 'liste' && cherche
    ? etat.articles.filter(a => !a.dansListe && sansAccents(a.nom).includes(cherche)).slice(0, 6) : [];
  $('suggestions').hidden = !connus.length;
  $('suggestions').replaceChildren(...connus.map(a => el('button', {
    onclick: () => {
      const { qte, unite } = analyserSaisie($('champ').value);
      $('champ').value = '';
      $('champ').focus();
      if (qte) Object.assign(a, { qte, unite });
      ajouter(a.nom);
    },
  }, a.nom)));
}

$('champ').oninput = suggerer;
$('ajout').onsubmit = e => {
  e.preventDefault();
  const saisie = $('champ').value;
  $('champ').value = '';
  $('champ').focus();
  ajouter(saisie);
};
$('recherche').oninput = afficher;
for (const b of document.querySelectorAll('[data-onglet]')) b.onclick = () => aller(b.dataset.onglet);
for (const b of document.querySelectorAll('[data-fermer]')) b.onclick = () => b.closest('dialog').close();

/* ---------- Modifier un article ---------- */

function ouvrirEdition(article) {
  enEdition = article;
  $('nom').value = article.nom;
  $('qte').value = nombre(article.qte);
  remplir($('unite'), UNITES.map(u => [u, u || 'pièce']), article.unite);
  $('prix').value = nombre(article.prix);
  remplir($('rayon'), optionsRayons(), article.rayon);
  remplir($('magasin'), optionsMagasins(), article.magasin);
  $('choix-magasin').hidden = !etat.magasins.length;
  $('note').value = article.note;
  $('retirer').textContent = article.dansListe ? 'Retirer de la liste' : 'Mettre dans la liste';
  $('erreur').hidden = true;
  nommerPrix();
  $('edition').showModal();
  $('edition').scrollTop = 0;
}

const nommerPrix = () => { $('label-prix').textContent = `Prix par ${unitePrix($('unite').value) || 'pièce'} (${etat.reglages.devise})`; };
$('unite').onchange = nommerPrix;

const pas = sens => {
  const saut = { g: 50, cl: 25 }[$('unite').value] ?? 1;
  const suivant = (lireNombre($('qte').value) ?? 0) + sens * saut;
  if (suivant > 0) $('qte').value = nombre(Math.round(suivant * 1000) / 1000);
};
$('moins').onclick = () => pas(-1);
$('plus').onclick = () => pas(1);

const montrerErreur = (id, texte) => {
  $(id).textContent = texte;
  $(id).hidden = false;
  $(id).scrollIntoView({ block: 'nearest' });
};

$('form-edition').onsubmit = e => {
  e.preventDefault();
  const nom = nettoyer($('nom').value);
  const doublon = trouver(etat.articles.filter(a => a !== enEdition), nom);
  const qte = lireNombre($('qte').value);
  const prix = lireNombre($('prix').value);
  if (!nom) return montrerErreur('erreur', 'Donnez un nom à l’article');
  if (doublon) return montrerErreur('erreur', `« ${doublon.nom} » existe déjà`);
  if (!qte) return montrerErreur('erreur', 'La quantité doit être un nombre supérieur à 0');
  if (nettoyer($('prix').value) && !prix) return montrerErreur('erreur', 'Le prix doit être un nombre supérieur à 0');
  $('edition').close();
  modifier(() => Object.assign(enEdition, {
    nom, qte, prix, unite: $('unite').value, rayon: $('rayon').value, magasin: $('magasin').value, note: nettoyer($('note').value),
  }));
};

$('retirer').onclick = () => {
  const a = enEdition;
  $('edition').close();
  modifier(() => { a.dansListe = !a.dansListe; a.coche = false; }, a.dansListe ? `« ${a.nom} » retiré de la liste` : `« ${a.nom} » est dans la liste`, true);
};

$('supprimer').onclick = () => {
  const a = enEdition;
  $('edition').close();
  modifier(() => { etat.articles = etat.articles.filter(x => x !== a); }, `« ${a.nom} » supprimé`, true);
};

/* ---------- Terminer la course ---------- */

function ouvrirFin() {
  const coches = visibles().filter(a => a.coche);
  const restants = visibles().length - coches.length;
  const prevu = total(coches);
  $('resume-fin').textContent = `${pluriel(coches.length, 'article')} dans le panier${restants ? `, ${restants} non pris qui ${restants > 1 ? 'restent' : 'reste'} dans la liste` : ''}.`;
  remplir($('magasin-fin'), optionsMagasins(), filtre);
  $('choix-magasin-fin').hidden = !etat.magasins.length;
  $('montant').value = '';
  $('montant').placeholder = prevu === null ? 'Facultatif' : `Estimé à ${argent(prevu)}`;
  $('garder').checked = etat.reglages.garder;
  $('erreur-fin').hidden = true;
  $('fin').showModal();
}

$('form-fin').onsubmit = e => {
  e.preventDefault();
  const montant = lireNombre($('montant').value);
  if (nettoyer($('montant').value) && !montant) return montrerErreur('erreur-fin', 'Le montant doit être un nombre supérieur à 0');
  const garder = $('garder').checked;
  $('fin').close();
  modifier(() => {
    etat.reglages.garder = garder;
    terminerCourse(etat, visibles().filter(a => a.coche), { magasin: nomMagasin($('magasin-fin').value), montant, garder });
  }, 'Course enregistrée dans l’historique', true);
  scrollTo(0, 0);
};

/* ---------- Partager, exporter, importer ---------- */

$('partager').onclick = async () => {
  const text = texteListe(visibles().filter(a => !a.coche), etat.rayons);
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      dire('Liste copiée');
    }
  } catch (e) {
    if (e.name !== 'AbortError') dire('Partage impossible');
  }
};

async function exporter() {
  const nom = `courses-${new Date().toLocaleDateString('sv')}.json`; // « sv » donne AAAA-MM-JJ
  const fichier = new File([JSON.stringify(etat, null, 2)], nom, { type: 'application/json' });
  // Sur iPhone, la feuille du système permet « Enregistrer dans Fichiers » ; ailleurs, téléchargement.
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier] });
    } catch (e) {
      if (e.name !== 'AbortError') dire('Export impossible');
    }
    return;
  }
  const lien = el('a', { href: URL.createObjectURL(fichier), download: nom });
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 60000);
}

function importer() {
  const choix = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  document.body.append(choix); // iOS peut ignorer un champ absent de la page.
  choix.oncancel = () => choix.remove();
  choix.onchange = async () => {
    let lu = null;
    try { lu = normaliser(JSON.parse(await choix.files[0].text())); } catch { /* traité ci-dessous */ }
    choix.remove();
    if (!lu || !(lu.articles.length || lu.historique.length)) return dire('Ce fichier n’est pas une sauvegarde valide');
    if (etat.articles.length && !confirm(`Remplacer vos données (${pluriel(etat.articles.length, 'article')}) par celles du fichier (${pluriel(lu.articles.length, 'article')}) ?`)) return;
    modifier(() => { etat = lu; }, 'Sauvegarde importée', true);
  };
  choix.click();
}

/* ---------- Système ---------- */

async function garderEveille() {
  const voulu = etat.reglages.eveille && onglet === 'liste' && document.visibilityState === 'visible';
  if (!voulu) {
    verrou?.release();
    verrou = null;
  } else if (!verrou || verrou.released) {
    try { verrou = await navigator.wakeLock?.request('screen'); } catch { /* refusé en économie d'énergie */ }
  }
}
document.addEventListener('visibilitychange', garderEveille);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', afficher);

// Données modifiées dans un autre onglet : les relire pour ne pas les écraser.
addEventListener('storage', e => {
  if (e.key !== CLE) return;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  dire('');
  etat = charger();
  afficher();
});

function annoncerVersion() {
  versionPrete = false;
  dire('Nouvelle version prête', 'Recharger', () => location.reload());
}

etat = charger();
if (localStorage.getItem(CLE) === null) enregistrer();
afficher();
navigator.storage?.persist?.();
if (navigator.serviceWorker) {
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      versionPrete = true;
      if ($('message').hidden) annoncerVersion();
    });
  }
  navigator.serviceWorker.register('./sw.js');
}
