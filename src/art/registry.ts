import type { ArtworkDef } from './types';
import { sumi } from './sumi';
import { watercolor } from './watercolor';
import { impression } from './impression';
import { calligraphy } from './calligraphy';
import { bloom } from './bloom';
import { feathers } from './feathers';
import { murmuration } from './murmuration';
import { codex } from './codex';
import { harmonograph } from './harmonograph';
import { horizon } from './horizon';

// Gallery order: the painterly, organic pieces lead.
export const ARTWORKS: ArtworkDef[] = [sumi, watercolor, impression, calligraphy, bloom, feathers, murmuration, codex, harmonograph, horizon];
export const COLLECTIONS = ['Ink & Paint', 'Nature', 'Line', 'Retro-future'] as const;
export const byId = (id: string) => ARTWORKS.find((a) => a.id === id);
