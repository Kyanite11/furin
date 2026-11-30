import type { ArtworkDef } from './types';
import { scope } from './scope';
import { strings } from './strings';
import { wave } from './wave';
import { wisp } from './wisp';
import { bounce } from './bounce';
import { fluid } from './fluid';
import { mesh } from './meshgrid';
import { hallway } from './hallway';
import { spectrum } from './spectrum';
import { studio } from './studio';
import { orbits } from './orbits';
import { corridor } from './corridor';
import { slinky } from './slinky';
import { lattice } from './lattice';
import { terrain } from './terrain';
import { wash } from './wash';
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
import { lightfall } from './lightfall';
import { mandala } from './mandala';
import { horizon } from './horizon';
import { impression } from './impression';
import { sumi } from './sumi';
import { watercolor } from './watercolor';
import { bloom } from './bloom';
import { feathers } from './feathers';

// Retired (code kept): calligraphy, codex, murmuration (round 3), harmonograph (round 5).
// Gallery order: hypnotic, atmospheric eye-candy leads; technical analyzers follow cleanly below.
export const ARTWORKS: ArtworkDef[] = [
  // Cosmos
  tunnel, kaleido, lightfall, binary, corona, warp, rings, mandala, aurora, embers, orbits,
  // Signal
  wisp, fluid, wave, hallway, mesh, bounce, strings, cymatics, orb, scope, contours, ridges, spectrum, studio,
  // Poster
  slinky, lattice, corridor,
  // Landscape
  terrain, horizon, nightdrive, rain,
  // Painterly
  impression, wash, watercolor, sumi, bloom, feathers,
];
export const COLLECTIONS = ['Cosmos', 'Signal', 'Poster', 'Landscape', 'Painterly'] as const;
export const byId = (id: string) => ARTWORKS.find((a) => a.id === id);
