import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logique.js';

const vide = () => L.normaliser([]);

test("l'ancienne liste est convertie sans perte", () => {
  const e = L.normaliser([{ nom: 'Lait', coche: true }, { nom: 'Pommes de terre', coche: false }]);
  assert.deepEqual(e.articles.map(a => [a.nom, a.coche, a.dansListe, a.rayon]),
    [['Lait', true, true, 'frais'], ['Pommes de terre', false, true, 'fruits']]);
});

test('une sauvegarde relue est identique', () => {
  const e = vide();
  e.magasins.push({ id: 'm', nom: 'Marché' });
  e.articles.push(L.creerArticle('Tomates', e.rayons, { qte: 1.5, unite: 'kg', prix: 8, magasin: 'm', note: 'mûres', coche: true }));
  L.terminerCourse(e, [...e.articles], { magasin: 'Marché', montant: null, garder: true });
  assert.deepEqual(L.normaliser(JSON.parse(JSON.stringify(e))), e);
});

test('un fichier étranger est refusé, un article abîmé est réparé', () => {
  for (const x of [null, 3, {}, 'a', { articles: 1 }]) assert.equal(L.normaliser(x), null);
  const e = L.normaliser({ articles: [null, { nom: ' ' }, { nom: 'Riz', qte: -2, prix: 'x', unite: '?', rayon: 'zz' }, { nom: 'riz' }], reglages: null });
  assert.equal(e.articles.length, 1);
  assert.deepEqual([e.articles[0].qte, e.articles[0].prix, e.articles[0].rayon], [1, null, '']);
});

test('rayon deviné', () => {
  const { rayons } = vide();
  const cas = { "Jus d'orange": 'boissons', 'Eau de Javel': 'entretien', 'Œufs': 'frais', 'Thé vert': 'epicerie', 'Haricots verts': 'fruits', 'Papier toilette': 'hygiene', 'Clous': '', 'Ailes de poulet': 'viandes' };
  for (const [nom, id] of Object.entries(cas)) assert.equal(L.devinerRayon(nom, rayons), id, nom);
  assert.equal(L.devinerRayon('Lait', []), '');
});

test('quantité lue dans la saisie', () => {
  const cas = {
    '2 kg de tomates': ['Tomates', 2, 'kg'], '500g farine': ['Farine', 500, 'g'], "1,5 l d'eau": ['Eau', 1.5, 'L'],
    '3 yaourts': ['Yaourts', 3, ''], 'lait x2': ['Lait', 2, ''], '2 boites de thon': ['Thon', 2, 'boîte'],
    '7up': ['7up', undefined, undefined], 'pain': ['Pain', undefined, undefined], '0 lait': ['0 lait', undefined, undefined], '': ['', undefined, undefined],
  };
  for (const [s, [nom, qte, unite]] of Object.entries(cas)) {
    const r = L.analyserSaisie(s);
    assert.deepEqual([r.nom, r.qte, r.unite], [nom, qte, unite], s);
  }
});

test('totaux', () => {
  const a = plus => L.creerArticle('x', [], plus);
  assert.equal(L.total([a({ prix: 12, qte: 500, unite: 'g' }), a({ prix: 0.1, qte: 3 }), a({})]), 6.3);
  assert.equal(L.total([a({})]), null);
});

test('terminer puis racheter', () => {
  const e = L.normaliser([{ nom: 'Lait', coche: true }, { nom: 'Riz' }]);
  L.terminerCourse(e, [e.articles[0]], { magasin: '', montant: 20, garder: false });
  assert.deepEqual(e.articles.map(a => [a.dansListe, a.coche]), [[false, false], [true, false]]);
  assert.equal(e.historique[0].total, 20);
  e.articles.splice(0, 1);
  L.racheter(e, e.historique[0]);
  assert.deepEqual(e.articles.map(a => [a.nom, a.dansListe]), [['Riz', true], ['Lait', true]]);
});

test('un rayon supprimé passe dans Autres', () => {
  const e = L.normaliser([{ nom: 'Lait' }]);
  assert.equal(L.grouper(e.articles, [])[0].rayon.nom, 'Autres');
});
