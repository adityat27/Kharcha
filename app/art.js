/* Kharcha: colours and drawings */
(function () {
'use strict';
const HUE = { Swiggy: '#ff6a2b', Food: '#ffd23f', Fuel: '#ff9dc4', Travel: '#4db5ff', Entertainment: '#ffffff', Stationery: '#2fd08c', Prints: '#b6efff' };
const TONE = { Swiggy: '#e24f0f', Food: '#ecb512', Fuel: '#f573a8', Travel: '#1f93ea', Entertainment: '#d6d6d6', Stationery: '#12b071', Prints: '#84dbf5' };
const DEEP = { Swiggy: '#e2500f', Food: '#b98700', Fuel: '#dd4a87', Travel: '#1273c4', Entertainment: '#000000', Stationery: '#0d8955', Prints: '#1f8fb0' };
const box = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
// a: solid shape, s: strokes in the same tone, c and k: shapes and strokes cut back out
const ART = {
  Swiggy: { a: 'M17 32H83L91 90A6 6 0 0 1 85 97H15A6 6 0 0 1 9 90Z', s: 'M34 32V24a16 16 0 0 1 32 0V32', k: 'M34 48a16 16 0 0 0 32 0' },
  Food: { a: 'M5 46H95A45 45 0 0 1 66 88V95H34V88A45 45 0 0 1 5 46Z', s: 'M33 32c-7-8 7-12 0-21M50 32c-7-8 7-12 0-21M67 32c-7-8 7-12 0-21', k: 'M20 60a30 30 0 0 0 12 15' },
  Fuel: { a: 'M50 3C50 3 85 42 85 64A35 35 0 0 1 15 64C15 42 50 3 50 3Z', k: 'M31 65a19 19 0 0 0 19 19' },
  Travel: { a: box(12, 8, 76, 74, 14) + box(19, 76, 16, 18, 5) + box(65, 76, 16, 18, 5), c: box(22, 20, 56, 30, 6) + dot(29, 66, 6) + dot(71, 66, 6) },
  Stationery: { a: 'M64 8L92 36L36 92L4 96L8 64Z', k: 'M54 20L80 46' },
  Prints: { a: 'M20 5H62L84 27V95H20Z', k: 'M36 44H68M36 60H68M36 76H56' },
  Entertainment: { a: 'M6 24H94V42A9 9 0 0 0 94 60V78H6V60A9 9 0 0 0 6 42Z', k: 'M62 34V68' },
  Others: { a: dot(19, 50, 12) + dot(50, 50, 12) + dot(81, 50, 12) }
};
window.Art = {
  ART, DEEP, hue: (light) => (light ? { ...HUE, Entertainment: '#e6e6e6' } : HUE), tone: (light) => (light ? { ...TONE, Entertainment: '#c9c9c9' } : TONE),
  // the logo: a rupee sign built from the app's colours, on a 220 square
  mark: [['M66 122L142 186', '#4db5ff'], ['M54 49H94C143 49 143 119 94 119H54', '#ff9dc4'], ['M54 49H168', '#ff6a2b'], ['M54 84H168', '#ffd23f']]
};
})();
