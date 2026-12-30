import { LifeTraceType } from '../../core/types';
import { LIFE_TRACE_COLORS } from './lifeTraceColors';

/** Couleur d'une section de l'Amibe (celle des traces de vie) */
export const AMOEBA_COLORS: Record<string, string> = {
  [LifeTraceType.RED]: LIFE_TRACE_COLORS.red, [LifeTraceType.YELLOW]: LIFE_TRACE_COLORS.yellow, [LifeTraceType.BLUE]: LIFE_TRACE_COLORS.blue,
};
