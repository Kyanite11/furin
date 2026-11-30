import type { ArtworkDef } from './types';
import { scope } from './scope';
import { strings } from './strings';
import { wave } from './wave';
import { wisp } from './wisp';
import { bounce } from './bounce';
import { fluid } from './fluid';
import { spectrum } from './spectrum';
import { studio } from './studio';
import { orbits } from './orbits';
import { corridor } from './corridor';
import { terrain } from './terrain';
import { orb } from './orb';
import { cymatics } from './cymatics';
import { contours } from './contours';
import { tunnel } from './tunnel';
import { ridges } from './waterfall';
import { rain } from './rain';
import { aurora } from './aurora';
import { nightdrive } from './nightdrive';
import { embers } from './embers';
import { rings } from './rings';
import { warp } from './warp';
import { corona } from './corona';
import { binary } from './binary';
import { kaleido } from './kaleido';
import { mandala } from './mandala';
import { horizon } from './horizon';
import { impression } from './impression';
import { sumi } from './sumi';
import { watercolor } from './watercolor';
import { bloom } from './bloom';
import { feathers } from './feathers';

// Retired (code kept): calligraphy, codex, murmuration (round 3), harmonograph (round 5).
// Gallery order: the pieces where you can see the music itself lead.
export const ARTWORKS: ArtworkDef[] = [spectrum, studio, wave, wisp, strings, orb, bounce, fluid, cymatics, contours, scope, ridges, tunnel, mandala, kaleido, warp, binary, corona, rings, aurora, embers, orbits, corridor, terrain, horizon, nightdrive, rain, impression, sumi, watercolor, bloom, feathers];
export const COLLECTIONS = ['Signal', 'Cosmos', 'Poster', 'Landscape', 'Painterly'] as const;
export const byId = (id: string) => ARTWORKS.find((a) => a.id === id);
