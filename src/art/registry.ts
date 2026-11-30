import type { ArtworkDef } from './types';
import { scope } from './scope';
import { tunnel } from './tunnel';
import { ridges } from './waterfall';
import { rain } from './rain';
import { aurora } from './aurora';
import { nightdrive } from './nightdrive';
import { embers } from './embers';
import { rings } from './rings';
import { harmonograph } from './harmonograph';
import { horizon } from './horizon';
import { impression } from './impression';
import { sumi } from './sumi';
import { watercolor } from './watercolor';
import { bloom } from './bloom';
import { feathers } from './feathers';

// Retired after round 3 (code kept): calligraphy, codex, murmuration.
// Gallery order: the pieces where you can see the music itself lead.
export const ARTWORKS: ArtworkDef[] = [scope, ridges, harmonograph, tunnel, rings, aurora, embers, horizon, nightdrive, rain, impression, sumi, watercolor, bloom, feathers];
export const COLLECTIONS = ['Signal', 'Cosmos', 'Landscape', 'Painterly'] as const;
export const byId = (id: string) => ARTWORKS.find((a) => a.id === id);
