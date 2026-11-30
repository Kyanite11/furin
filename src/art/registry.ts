import type { ArtworkDef } from './types';
import { sumi } from './sumi';

export const ARTWORKS: ArtworkDef[] = [sumi];
export const COLLECTIONS = ['Ink & Paint', 'Nature', 'Line', 'Retro-future'] as const;
export const byId = (id: string) => ARTWORKS.find((a) => a.id === id);
