/**
 * The light and air of each place. The sun and the hours are shared (engine/Sky.tsx); this is what
 * makes noon in London silver, in Singapore bright and humid and in San Francisco soft and warm.
 */
export interface Mood {
  /** Daytime sky: overhead and at the horizon. */
  top: string;
  hor: string;
  /** Sunlight colour and how strong it is (1 = the shared strength). */
  sun: string;
  sunI: number;
  /** Colour of the light in the shade, and how strong it is. */
  fill: string;
  fillI: number;
  /** Light bounced up off the ground. */
  bounce: string;
  /** City glow on the horizon after dark. */
  glow: string;
  /** Fair-weather cloud, 0 (none) to 1 (overcast). */
  cover: number;
  /** How far you can see (1 = the shared distance) and mist lying along the ground (0 to 1). */
  view: number;
  mist: number;
  /** Colour grade, in photo-editor terms. */
  contrast: number;
  saturation: number;
  warm: number;
  tint: [number, number, number];
}

const PARK: Mood = {
  top: '#3f8ddb', hor: '#dcefe6', sun: '#ffe6b4', sunI: 1, fill: '#c4d8ea', fillI: 1.25, bounce: '#7fa35a', glow: '#5a4a6a',
  cover: 0.24, view: 1.9, mist: 0.06, contrast: 1.05, saturation: 1.1, warm: 0.035, tint: [1.0, 1.0, 0.99],
};

export const MOODS: Record<string, Mood> = {
  park: PARK,
  // Crisp, high-contrast light between tall walls
  'new-york': {
    top: '#4688d0', hor: '#dbe6ee', sun: '#ffe7c2', sunI: 1.06, fill: '#c2cfe0', fillI: 1.3, bounce: '#9a8f80', glow: '#6e5a48',
    cover: 0.12, view: 1.55, mist: 0.1, contrast: 1.05, saturation: 1.04, warm: 0.03, tint: [1.0, 1.0, 1.0],
  },
  // Silver light under high, broken cloud
  london: {
    top: '#7f9bb8', hor: '#e3e6e4', sun: '#fff0d6', sunI: 0.78, fill: '#d2dae0', fillI: 1.45, bounce: '#8f8f84', glow: '#5e564c',
    cover: 0.46, view: 1.35, mist: 0.2, contrast: 1.03, saturation: 0.96, warm: 0.012, tint: [0.985, 1.0, 1.0],
  },
  // Humid sub-tropical haze: bright, warm distance, teal shade
  'hong-kong': {
    top: '#5b9fb8', hor: '#e9e0cb', sun: '#ffdca6', sunI: 0.96, fill: '#a9d3d2', fillI: 1.35, bounce: '#a08a70', glow: '#74566e',
    cover: 0.3, view: 1.6, mist: 0.36, contrast: 1.08, saturation: 1.16, warm: 0.03, tint: [1.0, 1.005, 0.99],
  },
  // Low golden Pacific light with sea fog lying in the distance
  'san-francisco': {
    top: '#4793d2', hor: '#f7e2c4', sun: '#ffd8a0', sunI: 1.02, fill: '#c9d3ea', fillI: 1.25, bounce: '#b3a184', glow: '#6a5a7a',
    cover: 0.18, view: 1.75, mist: 0.5, contrast: 1.03, saturation: 1.06, warm: 0.055, tint: [1.012, 1.0, 0.985],
  },
  // Equatorial noon: vivid blue, tall white cloud, green light under the trees
  singapore: {
    top: '#2597dc', hor: '#d6f3ee', sun: '#fff4da', sunI: 1.08, fill: '#c0e4e4', fillI: 1.35, bounce: '#86b070', glow: '#3a6a7a',
    cover: 0.34, view: 1.75, mist: 0.12, contrast: 1.06, saturation: 1.17, warm: 0.012, tint: [0.99, 1.01, 1.0],
  },
};

export const moodOf = (key: string): Mood => MOODS[key] ?? PARK;
