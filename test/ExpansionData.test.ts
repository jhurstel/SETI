import * as fs from 'fs';
import * as path from 'path';
import { parseAgencies, parseQuickStarts, parseResources } from '../src/core/expansionData';
import { LifeTraceType, RevenueType, SectorType } from '../src/core/types';
import { DataLoader } from '../src/core/DataLoader';
import { trace } from '../src/core/trace';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '../public', file), 'utf8');

describe("Données de l'extension", () => {
  test('les 21 cartes Démarrage rapide sont lues sans reste', () => {
    const { cards, errors } = parseQuickStarts(read('cards/early_start_ext1.csv'));
    expect(errors).toEqual([]);
    expect(cards).toHaveLength(21);
    const byId = Object.fromEntries(cards.map(c => [c.id, c]));
    expect(byId['Q.1'].top).toEqual({ signals: { sector: SectorType.KEPLER, amount: 2 } });
    expect(byId['Q.4'].top.signals?.sector).toBe(SectorType.BARNARD);
    expect(byId['Q.8']).toMatchObject({ top: { signals: { sector: SectorType.VEGA, amount: 1 } }, bottom: { signalToken: 1 } });
    expect(byId['Q.9']).toMatchObject({ top: { orbiter: 'venus' }, bottom: { pv: 3, media: 1, energy: 1 } });
    expect(byId['Q.14'].top).toEqual({ lifeTrace: LifeTraceType.RED });
    expect(byId['Q.15'].top).toEqual({ lifeTrace: LifeTraceType.YELLOW });
    expect(byId['Q.17'].bottom).toEqual({ pv: 3, credits: 1, card: 1 });
    expect(byId['Q.20']).toMatchObject({ top: { orbiter: 'neptune' }, revenueTuck: RevenueType.DATA });
    expect(byId['Q.21'].revenueTuck).toBe(RevenueType.CARD);
    // Chaque étoile citée existe : les 8 secteurs du plateau sont couverts par Q.1 à Q.8
    expect(new Set(cards.map(c => c.top.signals?.sector).filter(Boolean)).size).toBe(8);
  });

  test('les 11 agences sont lues sans reste, avec leurs codes', () => {
    const { agencies, errors } = parseAgencies(read('agencies/agencies_ext1.csv'));
    expect(errors).toEqual([]);
    expect(agencies.map(a => a.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const orbital = agencies[0];
    expect(orbital).toMatchObject({ id: 'agency-1', name: 'Orbital Dynamics', start: { probe: 2, media: 3, credits: 2, energy: 2 }, reservations: 2,
      revenue: { credits: 3, energy: 1, card: 1 }, passive: [{ type: 'PROBE_LIMIT', params: ['1'] }], action: { type: 'MOVE_PROBES', params: ['2'] } });
    expect(agencies[3].revenue).toEqual({ credits: 2, energy: 2, card: 1, signalToken: 1 });
    expect(agencies[3].start.data).toBe(1);
    expect(agencies[7].passive.map(e => e.type)).toEqual(['ON_PLAY_MISSION_MEDIA', 'START_MISSION_OBJECTIVE']);
    expect(agencies[8].action).toBeUndefined();
    expect(agencies[9].revenue).toEqual({ credits: 2, energy: 1, card: 1 });
    expect(agencies[10]).toMatchObject({ reservations: 0, start: { media: 7, credits: 3, energy: 2 } });
  });

  test('ressources : réservations, jeton Futurespan et parties inconnues', () => {
    expect(parseResources('1 Jeton Futurespan + 2 Réservations + 1 PV + 3 chats')).toEqual({ bonus: { pv: 1 }, reservations: 2, futurespan: true, unknown: ['3 chats'] });
    expect(parseQuickStarts('Id;Nom\nQ.X;2 Signaux Andromède + 1 Orbiteur Pluton + 1 Licorne\nQ.Y;1 Trace Bleue + Augmentez vos revenus de 1 Média grâce à cette carte\nQ.Z;Augmentez vos revenus de 1 Energie\nQ.W;Augmentez vos revenus de 1 Crédit').errors)
      .toEqual(['Q.X : 2 Signaux Andromède', 'Q.X : 1 Orbiteur Pluton', 'Q.X : 1 Licorne']);
    const tucks = parseQuickStarts('Q.Y;1 Trace Bleue + Augmentez vos revenus de 1 Média\nQ.Z;Augmentez vos revenus de 1 Energie\nQ.W;Augmentez vos revenus de 1 Crédit').cards;
    expect(tucks.map(c => c.revenueTuck)).toEqual([RevenueType.MEDIA, RevenueType.ENERGY, RevenueType.CREDIT]);
    expect(tucks[0].top.lifeTrace).toBe(LifeTraceType.BLUE);
    expect(parseAgencies('1;A;;1 Licorne;;;;').errors).toEqual(['A : 1 Licorne']);
    expect(parseResources('Licorne').unknown).toEqual(['Licorne']);
  });

  test("lecture du matériel : éléments non reconnus signalés, fichier absent sans plantage", async () => {
    const errors = jest.spyOn(trace, 'error').mockImplementation(() => {});
    try {
      DataLoader.setReader(async p => p.includes('agencies') ? ['Id;Nom', '1;A;;1 Licorne;;;;'].join('\n') : ['Id;Nom', 'Q.1;3 PV'].join('\n'));
      const material = await DataLoader.loadExpansion();
      expect(material.agencies).toHaveLength(1);
      expect(material.quickStarts).toHaveLength(1);
      expect(errors).toHaveBeenCalledWith('Extension : élément non reconnu (A : 1 Licorne)');
      DataLoader.setReader(async () => { throw new Error('absent'); });
      expect(await DataLoader.loadExpansion()).toEqual({ agencies: [], quickStarts: [], explorations: [] });
    } finally {
      errors.mockRestore();
      DataLoader.setReader(async p => fs.readFileSync(path.join(__dirname, '../public', p), 'utf8'));
    }
  });
});
