'use client';
import { create } from 'zustand';
import type { LocationId } from '@/game/types';
import type { RouteMode } from '@/game/routes';

/** The open sea or sky between two cities, crossed by boat or aircraft (see src/engine/route.ts). */
export interface Voyage {
  from: LocationId;
  to: LocationId;
  mode: RouteMode;
  /** Length of the open stretch in metres. */
  length: number;
  seed: number;
}

/** Which 3D scene is showing. Interiors are not saved: loading a world puts you outside. */
interface SceneStore {
  location: LocationId;
  interior: string | null; // building id
  /** Out between cities. `location` stays the city you left until you arrive. */
  voyage: Voyage | null;
  /** Increments on every scene change so components can reset. */
  key: number;
  /** Where to place the player after the scene builds. */
  spawn: { x: number; z: number; rot: number } | null;
  go: (location: LocationId, interior?: string | null, spawn?: SceneStore['spawn']) => void;
  /** Leave the city for the open sea or sky. */
  goVoyage: (v: Voyage) => void;
}

export const useScene = create<SceneStore>((set, get) => ({
  location: 'park',
  interior: null,
  voyage: null,
  key: 0,
  spawn: null,
  go: (location, interior = null, spawn = null) => set({ location, interior, spawn, voyage: null, key: get().key + 1 }),
  goVoyage: (voyage) => set({ voyage, interior: null, spawn: null, key: get().key + 1 }),
}));
