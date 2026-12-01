import type { ArtworkDef } from './types';
import { scope } from './scope';
import { strings } from './strings';
import { wave } from './wave';
import { wisp } from './wisp';
import { harmonics } from './harmonics';
import { loom } from './loom';
import { currents } from './currents';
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
// Gallery order: groups from the most loved and most alive down to the analyzers; favourites lead each group.
export const ARTWORKS: ArtworkDef[] = [
  // Flow
  fluid, lightfall, kaleido, mandala, cymatics, embers,
  // Line
  harmonics, loom, currents, wisp, strings, slipstream, wave, ridges, contours, mesh, scope,
  // Cosmos
  tunnel, rings, singularity, binary, corona, warp,
  // Form
  orb, ferrofluid, bounce, hallway,
  // Painterly
  impression, nocturne, watercolor, wash, sumi, bloom,
  // Landscape
  horizon, aurora, caustics, nightdrive, rain,
  // Poster
  slinky, deco, solstice, orbits, lattice,
  // Meters
  spectrum, studio,
];
// Pieces with depth get a slow camera drift (a Drift camera control), unless they already steer their own
for (const a of ARTWORKS) {
  if (a.drift === undefined || a.controls.some((c) => c.label === 'Drift' || c.id === 'camDrift')) continue;
  a.controls.push({ id: 'camDrift', label: 'Drift', hint: 'The camera drifts slowly around the scene. Drag to look around yourself', min: 0, max: 1, step: 0.01, default: a.drift, group: 'camera' });
}
export const COLLECTIONS = ['Flow', 'Line', 'Cosmos', 'Form', 'Painterly', 'Landscape', 'Poster', 'Meters'] as const;
export const byId = (id: string) => ARTWORKS.find((a) => a.id === id);
