import type { HeroClass } from '../../types';

/** Painted full-body portrait of a class (rendered from the in-game model; public/art/heroes). */
export const heroArt = (h: HeroClass): string => `${((import.meta as any).env?.BASE_URL as string) || '/'}art/heroes/${h}.webp`;
