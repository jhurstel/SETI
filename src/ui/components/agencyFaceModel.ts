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
      ? [{ kind: 'signal', color: SLOT_COLORS[slot.trigger.color] }, { kind: 'text', text: '/' }, { kind: 'signal', color: 'black' }]
      : [{ kind: 'tech', category: slot.trigger.category }],
    reward: slot.reward,
    effectType: 'AGENCY_SLOT',
  }));
  const color = slots[0].trigger.kind === 'color';
  return { kind: 'triggered', intro: color ? 'Lorsque vous jouez une carte :' : 'Lorsque vous recherchez :', circles };
}

