// Static game data shared by client, server and tests.
const P = (id, name, sp, sn, c, w, f, rubber, rubber2, handle, wood, need, sponge) => ({ id, name, speed: sp, spin: sn, control: c, weight: w, forgive: f, rubber, rubber2, handle, wood, need, sponge });
const R = '#c4131f', K = '#0e0e11';
// Every paddle spends the same 300-point budget on speed + spin + control + forgiveness (weight only trades power for recovery).
export const PADDLES = [
  P('club', 'Club Classic', 60, 65, 90, 80, 85, R, K, '#6b3f22', '#c89a62', 0), P('rookie', 'Rookie Pro', 65, 70, 85, 82, 80, R, K, '#1e4fa3', '#d3a76b', 0),
  P('allround', 'Meridian Allround', 72, 73, 80, 85, 75, R, K, '#12664f', '#c08a50', 1), P('blaze', 'Blaze 7', 90, 72, 70, 88, 68, '#e0301e', K, '#8f1d14', '#b57b45', 2),
  P('loop', 'Loop Theory', 72, 92, 70, 86, 66, R, K, '#3b1f78', '#c89a62', 2), P('wall', 'Rampart Chop', 55, 78, 90, 90, 77, R, K, '#28313b', '#a86f3c', 3),
  P('needle', 'Needlepoint', 70, 72, 95, 80, 63, '#1857c9', K, '#0c2f73', '#dcb988', 3), P('storm', 'Stormfront Carbon', 95, 78, 66, 89, 61, '#c4131f', K, '#20242c', '#5b4636', 4),
  P('viper', 'Viper Spin', 74, 97, 68, 84, 61, '#1d9b4b', K, '#0d4a25', '#c08a50', 4), P('feather', 'Featherlight', 76, 74, 82, 74, 68, '#e5559b', K, '#7b1f52', '#e2c394', 5),
  P('hammer', 'Hammerhead', 98, 70, 64, 95, 68, R, K, '#101418', '#7a5230', 5), P('silk', 'Silk Road', 74, 85, 84, 83, 57, '#7a2fd0', K, '#c79a2b', '#d3a76b', 6),
  P('metro', 'Metro Flex', 78, 76, 78, 82, 68, '#1857c9', K, '#d9dde2', '#b57b45', 6), P('aurora', 'Aurora ZL', 88, 86, 70, 86, 56, '#1aa6a6', K, '#0f3f55', '#c89a62', 7),
  P('granite', 'Granite Block', 68, 60, 92, 92, 80, R, K, '#5a5f66', '#8f6a44', 7), P('comet', 'Comet Trail', 92, 84, 68, 85, 56, '#ee6b1a', K, '#2a1a5e', '#c08a50', 8),
  P('zen', 'Zen Garden', 66, 80, 94, 81, 60, '#2f7d4f', K, '#e8e2d2', '#dcb988', 9), P('phantom', 'Phantom X', 90, 90, 72, 87, 48, '#101013', '#c4131f', '#b01226', '#2e2723', 10),
  P('titan', 'Titan Arc', 94, 88, 74, 91, 44, R, K, '#c9ced6', '#4a3a2c', 12), P('crown', 'World Crown', 90, 92, 82, 86, 36, '#c4131f', '#0e0e11', '#d4a72c', '#d8b27a', 15),
];
const L = (body, name, num, skin, hair, style, eye, kit, pattern, shorts, shoe, o = {}) => ({ body, name, num, skin, hair, style, eye, kit, pattern, shorts, shoe, ...o });
// ai: per-player leanings added to the difficulty profile. -1..1
export const ROSTER = [
  { id: 'kai', name: 'Kai Nakamura', nat: 'JPN', style: 'Fast, aggressive attacker', rating: 1180, paddle: PADDLES[3], ai: { aggr: .45, spin: 0, fh: .1, wide: .2, back: -.1, speed: .25, tempo: .3 }, strong: 'Early-ball attacks', weak: 'Heavy backspin', look: L('kai', 'Kai Nakamura', 11, '#e0b08c', '#15110f', 'spiky', '#2b1a10', ['#f4f5f7', '#d8242f', '#15171c'], 2, '#15171c', '#f2f2f2', { wristband: '#d8242f' }) },
  { id: 'marcus', name: 'Marcus King', nat: 'USA', style: 'Powerful forehand specialist', rating: 1390, paddle: PADDLES[10], ai: { aggr: .35, spin: 0, fh: .8, wide: .1, back: .05, speed: -.1, tempo: 0 }, strong: 'Forehand power', weak: 'Wide backhand', look: L('marcus', 'Marcus King', 23, '#6f452e', '#0d0a09', 'buzz', '#25150c', ['#14213d', '#f2b01e', '#ffffff'], 0, '#14213d', '#f2b01e', { wristband: '#ffffff', beard: .75 }) },
  { id: 'viktor', name: 'Viktor Ivanov', nat: 'BUL', style: 'Defensive wall', rating: 1560, paddle: PADDLES[5], ai: { aggr: -.7, spin: .2, fh: -.1, wide: -.1, back: .9, speed: 0, tempo: -.3, chop: .8 }, strong: 'Endless chop defence', weak: 'Short drops', look: L('viktor', 'Viktor Ivanov', 5, '#ecc4ab', '#6b5138', 'crop', '#5d7f98', ['#e9ecef', '#0f7a4a', '#0f7a4a'], 5, '#0f3d2a', '#ffffff', { beard: .55 }) },
  { id: 'luca', name: 'Luca Romano', nat: 'ITA', style: 'Unpredictable spin specialist', rating: 1740, paddle: PADDLES[8], ai: { aggr: .05, spin: .7, fh: 0, wide: .25, back: .05, speed: 0, tempo: .1, side: .7, chaos: .5 }, strong: 'Sidespin and disguise', weak: 'Flat speed', look: L('luca', 'Luca Romano', 77, '#d9a27c', '#2a1a10', 'curls', '#4c3a1e', ['#1766c2', '#0a2f66', '#ffffff'], 3, '#ffffff', '#1766c2', { wristband: '#ffffff', beard: .35 }) },
  { id: 'elena', name: 'Elena Fischer', nat: 'GER', style: 'Precision and tactical placement', rating: 1930, paddle: PADDLES[6], ai: { aggr: 0, spin: 0, fh: 0, wide: .6, back: 0, speed: .05, tempo: 0, acc: .5 }, strong: 'Line-painting placement', weak: 'Raw power', look: L('elena', 'Elena Fischer', 8, '#f0cbb4', '#c89b58', 'ponytail', '#6d8f7a', ['#17181c', '#e5b80b', '#c8102e'], 1, '#17181c', '#e5b80b', { brow: .6 }) },
  { id: 'jin', name: 'Jin Park', nat: 'KOR', style: 'Lightning-fast counterattacker', rating: 2140, paddle: PADDLES[9], ai: { aggr: .3, spin: -.1, fh: -.1, wide: .15, back: -.15, speed: .5, tempo: .6 }, strong: 'Reflex counters', weak: 'Slow, loopy balls', look: L('jin', 'Jin Park', 9, '#e8bd9c', '#1a1310', 'swept', '#2a1a11', ['#7be0e8', '#143a6b', '#ffffff'], 4, '#143a6b', '#7be0e8', {}) },
  { id: 'sofia', name: 'Sofia Mendes', nat: 'BRA', style: 'Tactical all-rounder', rating: 2330, paddle: PADDLES[11], ai: { aggr: .1, spin: .25, fh: .05, wide: .3, back: 0, speed: .15, tempo: .1, side: .2 }, strong: 'No obvious holes', weak: 'Pace changes to the body', look: L('sofia', 'Sofia Mendes', 10, '#a9714c', '#1c110c', 'bun', '#3b2413', ['#ffd21f', '#0b8f47', '#0b3d91'], 2, '#0b3d91', '#ffffff', { wristband: '#0b8f47' }) },
  { id: 'wei', name: 'Wei Chen', nat: 'CHN', style: 'World champion, adaptive strategist', rating: 2620, paddle: PADDLES[19], ai: { aggr: .3, spin: .3, fh: .15, wide: .4, back: 0, speed: .3, tempo: .3, side: .3, acc: .4 }, strong: 'Learns your patterns', weak: 'You will have to find it', look: L('wei', 'Wei Chen', 1, '#e3b590', '#0f0c0b', 'crop', '#20130c', ['#c8102e', '#7d0a1c', '#ffd75e'], 3, '#1a1012', '#c8102e', { wristband: '#ffd75e' }) },
];
export const LEVELS = ['Beginner', 'Casual', 'Intermediate', 'Advanced', 'Expert', 'Professional', 'Elite', 'World Champion'];
export const ARENAS = [
  { id: 'tokyo', name: 'Tokyo International Arena', sub: 'LED ribbons over a mirror-polished floor' }, { id: 'shanghai', name: 'Shanghai Championship Centre', sub: 'Red and gold, full broadcast rig' },
  { id: 'toronto', name: 'Toronto Sports Arena', sub: 'Glass walls and winter dusk' }, { id: 'euro', name: 'European Grand Championship', sub: 'Blue court beneath a vaulted hall' },
  { id: 'club', name: 'Underground Ping Pong Club', sub: 'Brick, neon and pendant lamps' }, { id: 'rooftop', name: 'Rooftop Arena', sub: 'City skyline at sunset' },
  { id: 'resort', name: 'Luxury Resort', sub: 'Palms, terrace and open sea' }, { id: 'final', name: 'World Championship Final', sub: 'Spotlights and a full house' },
];
export const SKINS = ['#f3d3bf', '#ecc4ab', '#e0b08c', '#d2a07a', '#b98058', '#96613f', '#6f452e', '#4a2c1e'];
export const HAIRS = ['#0f0c0b', '#2a1a10', '#5a3820', '#8a5a30', '#c89b58', '#e6d3a3', '#8e2f1a', '#9aa0a6', '#2456c7', '#c2347f'];
export const KITS = [['#101a33', '#1e6bff', '#ffffff'], ['#f4f5f7', '#d8242f', '#15171c'], ['#c8102e', '#7d0a1c', '#ffd75e'], ['#0f7a4a', '#0a3f28', '#ffffff'], ['#17181c', '#e5b80b', '#ffffff'], ['#7be0e8', '#143a6b', '#ffffff'], ['#5b2a9d', '#ff5fa2', '#ffffff'], ['#ff7a1a', '#1b1b1f', '#ffffff'], ['#ffffff', '#c9d3df', '#101a33']];
export const DEFAULT_LOOK = { body: 'you_m', name: 'Player', num: 7, skin: SKINS[3], hair: HAIRS[1], style: 'crop', eye: '#4a2f1b', kit: KITS[0], pattern: 0, shorts: '#101a33', shoe: '#ffffff', wristband: '#1e6bff', beard: 0 };
