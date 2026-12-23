// Tuning numbers and the racer roster for Neon Harbour Kart GP.
// The playfield is a fixed 1280x720 logical canvas; the world is bigger and
// the camera follows the player kart around the harbour circuit.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1600 };
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;

/** Road half-width in world pixels; kerbs sit just outside this. */
export const ROAD_HALF = 104;
export const KART = {
  radius: 24,          // collision circle
  maxSpeed: 430,       // px/s on tarmac
  boostSpeed: 652,
  offRoadSpeed: 205,   // dockside cobbles slow you, but not to a crawl
  accel: 345,          // slightly punchier launch out of slow corners
  brake: 520,
  reverseSpeed: 130,
  turnRate: 2.9,       // rad/s at full lock, scaled by speed
  grip: 6.7,           // how fast velocity aligns with heading; a touch less drift
};

export const ITEMS = {
  boost:  { name: 'Turbo Boost',  color: '#ff9f2e', glyph: '»' },
  shield: { name: 'Bubble Shield', color: '#39d5ff', glyph: '◎' },
  slick:  { name: 'Oil Slick',    color: '#b388ff', glyph: '●' },
  rocket: { name: 'Star Rocket',  color: '#ff4d7e', glyph: '★' },
};

/**
 * The eight racers. The player is index 0 ("You"); the rest are harbour
 * regulars with their own colours, numbers and driving skill (0..1).
 */
export const RACERS = [
  { name: 'You',   number: 7,  body: '#ffcf3f', trim: '#e33e5a', helmet: '#e33e5a', skill: 1.0 },
  { name: 'Mina',  number: 3,  body: '#ff5d8f', trim: '#7b2ff7', helmet: '#ffffff', skill: 0.94 },
  { name: 'Bruno', number: 12, body: '#3fa7ff', trim: '#0b3d91', helmet: '#ffd23f', skill: 0.90 },
  { name: 'Pip',   number: 5,  body: '#39d98a', trim: '#0e6e4e', helmet: '#ff8c42', skill: 0.88 },
  { name: 'Suki',  number: 9,  body: '#b388ff', trim: '#4a2c82', helmet: '#39d5ff', skill: 0.92 },
  { name: 'Otto',  number: 21, body: '#ff8c42', trim: '#8a3b12', helmet: '#2b2b3a', skill: 0.85 },
  { name: 'Lena',  number: 4,  body: '#4dd0e1', trim: '#006064', helmet: '#ff5d8f', skill: 0.89 },
  { name: 'Rocco', number: 18, body: '#ef5350', trim: '#5e1414', helmet: '#ffe082', skill: 0.86 },
];

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const BEST_KEY = 'neon-harbour-kart.best-lap';
