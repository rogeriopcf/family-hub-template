// Bound view of the canonical family.config.json (project root).
import raw from '../../family.config.json';
import {
  normaliseConfig,
  canonChild as canonChildOf,
  parentByEmail as parentByEmailOf,
  readerInitial as readerInitialOf,
  allKidNames as allKidNamesOf,
} from '../../shared/config.mjs';

export const CONFIG = normaliseConfig(raw);
export const canonChild = (name) => canonChildOf(CONFIG, name);
export const parentByEmail = (email) => parentByEmailOf(CONFIG, email);
export const readerInitial = (email) => readerInitialOf(CONFIG, email);
export const allKidNames = () => allKidNamesOf(CONFIG);
