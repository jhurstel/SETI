import { Bonus, Game, LifeTraceType } from '../../core/types';
import { LifeTraceColor } from '../styles/lifeTraceColors';

/** Couleur de chaque piste de traces de vie */
export const TRACK_COLORS: Record<LifeTraceType, string> = {
    [LifeTraceType.RED]: '#ff6b6b',
    [LifeTraceType.YELLOW]: '#ffd700',
    [LifeTraceType.BLUE]: '#4a9eff',
    [LifeTraceType.ANY]: '#cccccc',
};

/** Couleur d'une trace de vie dans les messages (« Nécessite une trace de vie rouge ») */
export const TRACE_WORDS: Record<LifeTraceType, string> = {
    [LifeTraceType.RED]: 'rouge', [LifeTraceType.YELLOW]: 'jaune', [LifeTraceType.BLUE]: 'bleue', [LifeTraceType.ANY]: 'quelconque',
};

/** Couleur d'icône de chaque couleur de trace */
export const TRACE_ICON_COLORS: Record<string, LifeTraceColor> = { [LifeTraceType.RED]: 'red', [LifeTraceType.YELLOW]: 'yellow', [LifeTraceType.BLUE]: 'blue' };

/** Couleur d'un marqueur (joueur ou neutre) */
export const markerColor = (game: Game, playerId: string) =>
    playerId === 'neutral' ? '#888' : game.players.find(p => p.id === playerId)?.color || '#fff';

/** Emplacements fixes d'une piste, du haut vers le bas, regroupés par niveau de danger consécutif (Exertiens) */
export const dangerZones = (fixedSlots: Bonus[]): { danger?: number, indices: number[] }[] => {
    const zones: { danger?: number, indices: number[] }[] = [];
    for (let index = fixedSlots.length - 1; index >= 0; index--) {
        const danger = fixedSlots[index].danger;
        const last = zones[zones.length - 1];
        if (last && last.danger === danger) last.indices.push(index);
        else zones.push({ danger, indices: [index] });
    }
    return zones;
};

/** Mascamites : nombre d'emplacements bleus du bas affichés en colonne (les suivants forment le triangle) */
export const MASCAMITE_BLUE_COLUMN = 3;

/**
 * Colonnes du triangle des emplacements bleus Mascamites, de gauche (pointe) à droite (base),
 * chaque colonne de haut en bas. Le remplissage commence en bas de la base : 3 jetons → 2 → 1.
 */
export const mascamiteTriangleColumns = (slotCount: number): number[][] => {
    const columns: number[][] = [];
    let index = MASCAMITE_BLUE_COLUMN;
    for (let height = 3; height >= 1 && index < slotCount; height--) {
        const column: number[] = [];
        for (let i = 0; i < height && index < slotCount; i++) column.unshift(index++);
        columns.unshift(column);
    }
    return columns;
};
