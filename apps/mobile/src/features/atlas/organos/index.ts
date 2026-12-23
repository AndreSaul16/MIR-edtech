import type { Organo } from '../types';
import { cerebro } from './cerebro';
import { corazon } from './corazon';
import { higado } from './higado';
import { ojo } from './ojo';
import { pulmon } from './pulmon';
import { rinon } from './rinon';

export const ORGANOS: readonly Organo[] = [corazon, cerebro, pulmon, rinon, higado, ojo];
export const organoPorId = (id?: string) => ORGANOS.find((o) => o.id === id);
