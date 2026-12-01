import type { ArtworkDef } from './types';
import { scope } from './scope';
import { strings } from './strings';
import { wave } from './wave';
import { wisp } from './wisp';
import { harmonics } from './harmonics';
import { ferrofluid } from './ferrofluid';
import { slipstream } from './slipstream';
import { bounce } from './bounce';
import { fluid } from './fluid';
import { mesh } from './meshgrid';
import { hallway } from './hallway';
import { spectrum } from './spectrum';
import { studio } from './studio';
import { orbits } from './orbits';
import { slinky } from './slinky';
import { lattice } from './lattice';
import { solstice } from './solstice';
import { deco } from './deco';
import { wash } from './wash';
import { orb } from './orb';
import { cymatics } from './cymatics';
import { contours } from './contours';
import { tunnel } from './tunnel';
import { singularity } from './singularity';
import { ridges } from './waterfall';
import { rain } from './rain';
import { caustics } from './caustics';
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
import { nocturne } from './nocturne';
import { sumi } from './sumi';
import { watercolor } from './watercolor';
import { bloom } from './bloom';

// Retired (code kept): calligraphy, codex, murmuration (round 3), harmonograph (round 5), corridor (round 10 → Tunnel), terrain (round 11 → Ridges Terrain Mesh), feathers (round 12: thin, and the music barely showed).
// Gallery order: hypnotic, atmospheric eye-candy leads; technical analyzers follow cleanly below.
export const ARTWORKS: ArtworkDef[] = [
  // Cosmos
  singularity, tunnel, kaleido, lightfall, binary, corona, warp, rings, mandala, aurora, embers,
  // Signal
  slipstream, wisp, harmonics, ferrofluid, fluid, wave, hallway, mesh, bounce, strings, cymatics, orb, scope, contours, ridges, spectrum, studio,
  // Poster
  slinky, deco, solstice, orbits, lattice,
  // Landscape
  horizon, nightdrive, caustics, rain,
  // Painterly
  impression, nocturne, wash, watercolor, sumi, bloom,
];
export const COLLECTIONS = ['Cosmos', 'Signal', 'Poster', 'Landscape', 'Painterly'] as const;
export const byId = (id: string) => ARTWORKS.find((a) => a.id === id);
