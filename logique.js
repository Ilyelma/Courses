// Données et calculs, sans affichage. Tests : node --test

// Ordre par défaut des rayons, puis les mots qui y rangent un nouvel article.
const RAYONS = [
  ['fruits', 'Fruits et légumes', 'pomme,poire,banane,orange,citron,clementine,mandarine,fraise,raisin,peche,abricot,kiwi,mangue,ananas,melon,pasteque,avocat,datte,figue,grenade,cerise,fruit,legume,tomate,salade,laitue,concombre,carotte,courgette,aubergine,poivron,piment,oignon,ail,echalote,navet,betterave,chou,brocoli,epinard,haricot vert,petit pois,artichaut,fenouil,celeri,potiron,citrouille,courge,champignon,radis,gingembre,persil,coriandre,menthe,basilic,patate'],
  ['boulangerie', 'Boulangerie', 'pain,baguette,croissant,brioche,batbout,msemen,harcha,khobz,baghrir,viennoiserie,gateau,tarte,pita'],
  ['viandes', 'Viandes et poissons', 'viande,poulet,boeuf,veau,agneau,dinde,escalope,steak,merguez,saucisse,kefta,jambon,charcuterie,poisson,saumon,sardine,crevette,merlan,cabillaud,calamar'],
  ['frais', 'Produits frais', 'lait,beurre,fromage,yaourt,yogourt,creme,oeuf,raib,lben,jben,margarine,mozzarella,danone'],
  ['epicerie', 'Épicerie', 'riz,pate,spaghetti,couscous,semoule,farine,sucre,sel,poivre,epice,cumin,paprika,safran,curcuma,cannelle,huile,vinaigre,sauce,ketchup,mayonnaise,moutarde,lentille,pois chiche,feve,haricot,conserve,thon,olive,the,cafe,chocolat,biscuit,cereale,confiture,miel,nutella,chips,noix,amande,cacahuete,levure,vanille,soupe,bouillon,harissa'],
  ['surgeles', 'Surgelés', 'surgele,glace,frite,pizza,glacon'],
  ['boissons', 'Boissons', 'eau,jus,soda,coca,limonade,sirop,boisson'],
  ['hygiene', 'Hygiène', 'savon,shampoing,shampooing,dentifrice,brosse a dent,deodorant,gel douche,rasoir,coton,mouchoir,papier toilette,couche,lingette,parfum,serviette hygienique,creme solaire,creme hydratante'],
  ['entretien', 'Entretien', 'lessive,javel,eau de javel,adoucissant,eponge,liquide vaisselle,detergent,sac poubelle,essuie tout,papier aluminium,papier cuisson,film alimentaire,nettoyant,balai,ampoule,pile'],
];

export const UNITES = ['', 'kg', 'g', 'L', 'cl', 'paquet', 'boîte', 'bouteille'];
// Le prix d'un article en g ou en cl se saisit au kg ou au litre, comme en magasin.
const PRIX_PAR = { g: ['kg', 1000], cl: ['L', 100] };
export const unitePrix = unite => PRIX_PAR[unite]?.[0] ?? unite;

export const nettoyer = nom => String(nom ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
const minuscules = nom => nom.toLocaleLowerCase('fr');
// Les accents comptent : « pâte » et « pâté » sont deux articles.
export const trouver = (liste, nom) => liste.find(x => minuscules(x.nom) === minuscules(nom));

export const sansAccents = texte => minuscules(texte).replace(/œ/g, 'oe').normalize('NFD').replace(/\p{M}/gu, '');
const mots = texte => ` ${sansAccents(texte).split(/[^a-z0-9]+/).map(m => m.length > 3 ? m.replace(/[sx]$/, '') : m).join(' ')} `;

const MOTS_CLES = RAYONS.flatMap(([id, , liste]) => liste.split(',').map(m => [mots(m), id]));

// Le premier mot connu l'emporte (« jus d'orange » : boissons), puis l'expression la plus longue.
export function devinerRayon(nom, rayons) {
  const texte = mots(nom);
  const [meilleur] = MOTS_CLES
    .map(([mot, id]) => ({ id, position: texte.indexOf(mot), longueur: mot.length }))
    .filter(m => m.position >= 0)
    .sort((a, b) => a.position - b.position || b.longueur - a.longueur);
  return rayons.some(r => r.id === meilleur?.id) ? meilleur.id : '';
}

export const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function lireNombre(texte) {
  const n = Number(String(texte ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n < 1e6 ? n : null;
}

const majuscule = nom => nom.charAt(0).toLocaleUpperCase('fr') + nom.slice(1);

// « 2 kg de tomates », « 500g farine », « 3 yaourts », « lait x2 »
export function analyserSaisie(saisie) {
  const texte = nettoyer(saisie);
  const abreges = { kg: 'kg', g: 'g', l: 'L', cl: 'cl', paquet: 'paquet', boîte: 'boîte', boite: 'boîte', bouteille: 'bouteille' };
  let m = texte.match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|l|cl|(?:paquet|bo[iî]te|bouteille)s?)\s+(?:de\s+|d['’]\s*)?(.+)$/i);
  if (m && lireNombre(m[1])) return { nom: majuscule(m[3]), qte: lireNombre(m[1]), unite: abreges[minuscules(m[2]).replace(/s$/, '')] };
  m = texte.match(/^(?<qte>\d{1,3})\s+(?<nom>.+)$/) ?? texte.match(/^(?<nom>.+?)\s+x\s?(?<qte>\d{1,3})$/i);
  if (m && lireNombre(m.groups.qte)) return { nom: majuscule(m.groups.nom), qte: lireNombre(m.groups.qte), unite: '' };
  return { nom: majuscule(texte) };
}

export const prixArticle = a => a.prix === null ? null : a.prix * a.qte / (PRIX_PAR[a.unite]?.[1] ?? 1);
// null si aucun article n'a de prix : « 0 DH » serait faux.
export function total(articles) {
  const prix = articles.map(prixArticle).filter(p => p !== null);
  return prix.length ? Math.round(prix.reduce((s, p) => s + p, 0) * 100) / 100 : null;
}

export const formaterQte = ({ qte, unite }) => {
  if (qte === 1 && !unite) return '';
  const nombre = qte.toLocaleString('fr', { maximumFractionDigits: 3 });
  if (!unite) return `× ${nombre}`;
  return `${nombre} ${unite}${unite.length > 2 && qte >= 2 ? 's' : ''}`;
};

export function grouper(articles, rayons) {
  const connus = new Set(rayons.map(r => r.id));
  return [...rayons, { id: '', nom: 'Autres' }]
    .map(rayon => ({ rayon, articles: articles.filter(a => (connus.has(a.rayon) ? a.rayon : '') === rayon.id) }))
    .filter(g => g.articles.length);
}

export function texteListe(articles, rayons) {
  return ['Liste de courses', ...grouper(articles, rayons).map(g =>
    [g.rayon.nom, ...g.articles.map(a => `- ${[a.nom, formaterQte(a), a.note].filter(Boolean).join(', ')}`)].join('\n')
  )].join('\n\n');
}

export function creerArticle(nom, rayons, plus = {}) {
  return { id: nouvelId(), nom, rayon: devinerRayon(nom, rayons), magasin: '', qte: 1, unite: '', prix: null, note: '', dansListe: true, coche: false, ...plus };
}

// Range les articles cochés dans l'historique. « garder » : ils restent dans la liste, décochés.
export function terminerCourse(etat, achetes, { magasin, montant, garder, date = Date.now() }) {
  etat.historique.unshift({
    id: nouvelId(), date, magasin, total: montant ?? total(achetes),
    articles: achetes.map(({ nom, qte, unite, prix }) => ({ nom, qte, unite, prix })),
  });
  for (const a of achetes) {
    a.coche = false;
    a.dansListe = garder;
  }
}

export function racheter(etat, course) {
  for (const { nom, qte, unite, prix } of course.articles) {
    const connu = trouver(etat.articles, nom);
    if (!connu) etat.articles.push(creerArticle(nom, etat.rayons, { qte, unite, prix }));
    else if (!connu.dansListe) Object.assign(connu, { dansListe: true, coche: false, qte, unite });
  }
}

const tableau = x => Array.isArray(x) ? x.filter(e => e && typeof e === 'object') : [];
const nommes = liste => tableau(liste).map(({ id, nom }) => ({ id: String(id ?? ''), nom: nettoyer(nom) })).filter(x => x.id && x.nom);
const quantite = ({ qte, unite, prix }) => ({
  qte: lireNombre(qte) ?? 1, unite: UNITES.includes(unite) ? unite : '', prix: lireNombre(prix),
});

// Accepte l'ancien format [{ nom, coche }], une sauvegarde ou rien, et rend toujours un état complet.
// Renvoie null si les données ne sont pas une liste de courses.
export function normaliser(brut) {
  const ancien = Array.isArray(brut);
  const source = ancien ? { articles: brut } : brut;
  if (!source || !Array.isArray(source.articles)) return null;

  const rayons = Array.isArray(source.rayons) ? nommes(source.rayons) : RAYONS.map(([id, nom]) => ({ id, nom }));
  const magasins = nommes(source.magasins);
  const existe = (liste, id) => liste.some(x => x.id === id) ? id : '';
  const articles = [];
  for (const a of tableau(source.articles)) {
    const nom = nettoyer(a.nom);
    if (!nom || trouver(articles, nom)) continue;
    const article = creerArticle(nom, rayons, {
      magasin: existe(magasins, a.magasin), ...quantite(a), note: nettoyer(a.note),
      dansListe: ancien || a.dansListe === true, coche: a.coche === true && (ancien || a.dansListe === true),
    });
    if (a.id) article.id = String(a.id);
    if (!ancien) article.rayon = existe(rayons, a.rayon);
    articles.push(article);
  }
  const historique = tableau(source.historique).filter(c => Number.isFinite(c.date)).map(c => ({
    id: String(c.id ?? nouvelId()), date: c.date, magasin: nettoyer(c.magasin), total: lireNombre(c.total),
    articles: tableau(c.articles).map(a => ({ nom: nettoyer(a.nom), ...quantite(a) })).filter(a => a.nom),
  }));
  const r = source.reglages ?? {};
  return {
    version: 2, articles, rayons, magasins, historique,
    reglages: {
      theme: ['clair', 'sombre'].includes(r.theme) ? r.theme : 'auto',
      grand: r.grand === true,
      parRayon: r.parRayon !== false,
      eveille: r.eveille === true,
      garder: r.garder !== false,
      devise: nettoyer(r.devise).slice(0, 5) || 'DH',
      budget: lireNombre(r.budget),
    },
  };
}
