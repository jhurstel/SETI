/** Description de la face d'une agence (TS pur, sans React) : mission de l'agence dessinée comme celle d'une carte */
import { Agency, SectorType } from '../../core/types';
import { rewardSlotsOf } from '../../core/agencyRules';
import { MissionCircle, MissionPanel } from './cardFaceModel';

/** Couleur de signal de chaque emplacement Récompense de Cosmos Strategy Group */
const SLOT_COLORS: Partial<Record<SectorType, 'red' | 'yellow' | 'blue'>> = {
  [SectorType.YELLOW]: 'yellow', [SectorType.RED]: 'red', [SectorType.BLUE]: 'blue',
};

/**
 * Emplacements Récompense d'une agence (Cosmos, Helion) dessinés comme une mission déclenchable : onglet du déclencheur
 * (signal de la couleur ou noir ; catégorie de technologie) au-dessus du cercle de la récompense
 */
export function agencyMissionPanel(agency: Agency): MissionPanel | undefined {
  const slots = rewardSlotsOf(agency);
  if (slots.length === 0) return undefined;
  const circles = slots.map((slot): MissionCircle => ({
    label: slot.label,
    symbols: slot.trigger.kind === 'color'
      ? [{ kind: 'scanCard', color: SLOT_COLORS[slot.trigger.color]! }, { kind: 'text', text: '/' }, { kind: 'scanCard', color: 'black' }]
      : [{ kind: 'tech', category: slot.trigger.category }],
    reward: slot.reward,
    effectType: 'AGENCY_SLOT',
  }));
  const color = slots[0].trigger.kind === 'color';
  // « Lorsque vous [action principale en hexagone]: » : Jouer une carte (Cosmos), Rechercher une technologie (Helion)
  return { kind: 'triggered', intro: 'Lorsque vous', introSymbols: [{ kind: 'action', action: color ? 'card' : 'research' }], circles };
}

/** Couleur de bandeau de chaque agence (d'après les cartes du livret), par numéro */
const AGENCY_COLORS: Record<number, string> = {
  1: '#e8731c', 2: '#c62f35', 3: '#5d6b5f', 4: '#b1185f', 5: '#1f7fb6', 6: '#4a5a6a',
  7: '#5b3f9e', 8: '#2e8a8a', 9: '#2b4f8c', 10: '#d39b1e', 11: '#1d7a52',
};

/** Couleur de l'agence (bandeau de sa face, cadre de ses actions sur le plateau du joueur) */
export const agencyColor = (agency: Agency): string => AGENCY_COLORS[agency.number] ?? '#3a4a5a';
