// Two palettes. The default is built on the Okabe-Ito colorblind-safe set;
// hazards also differ by shape (spiky frost, eyed wisps), never by color alone.

export interface Palette {
  skyTop: string;
  skyBottom: string;
  star: string;
  ember: string;
  emberCore: string;
  hearth: string;
  hearthGlow: string;
  drover: string;
  droverRing: string;
  frost: string;
  frostEdge: string;
  wisp: string;
  wispEye: string;
  wall: string;
  wallTop: string;
  wind: string;
  text: string;
  textDim: string;
  danger: string;
}

export const DEFAULT_PALETTE: Palette = {
  skyTop: '#0b1026',
  skyBottom: '#1d1633',
  star: 'rgba(255,255,255,0.7)',
  ember: '#E69F00',
  emberCore: '#FFE0A3',
  hearth: '#F0E442',
  hearthGlow: 'rgba(240,228,66,0.35)',
  drover: '#56B4E9',
  droverRing: 'rgba(86,180,233,0.25)',
  frost: 'rgba(170,215,245,0.55)',
  frostEdge: '#E8F6FF',
  wisp: '#CC79A7',
  wispEye: '#FFFFFF',
  wall: '#343a4f',
  wallTop: '#4f5670',
  wind: 'rgba(255,255,255,0.10)',
  text: '#F6F2E6',
  textDim: 'rgba(246,242,230,0.65)',
  danger: '#D55E00',
};

export const HIGH_CONTRAST_PALETTE: Palette = {
  skyTop: '#000000',
  skyBottom: '#000000',
  star: 'rgba(255,255,255,0.35)',
  ember: '#FFB000',
  emberCore: '#FFFFFF',
  hearth: '#FFFFFF',
  hearthGlow: 'rgba(255,255,255,0.25)',
  drover: '#00E5FF',
  droverRing: 'rgba(0,229,255,0.35)',
  frost: 'rgba(255,255,255,0.18)',
  frostEdge: '#FFFFFF',
  wisp: '#FF4FD8',
  wispEye: '#000000',
  wall: '#6b6b6b',
  wallTop: '#a0a0a0',
  wind: 'rgba(255,255,255,0.22)',
  text: '#FFFFFF',
  textDim: '#DDDDDD',
  danger: '#FF6A00',
};
