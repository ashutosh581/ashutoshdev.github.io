import fs from 'fs';
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
// Regenerates assets/img/hkh-map.svg from Natural Earth data.
//   npm install d3-geo topojson-client world-atlas sane-topojson
//   node scripts/build_hkh_map.mjs
// NM = node_modules folder holding the data packages; OUT = output file.
const NM = process.env.NM || 'node_modules';
const OUT = process.env.OUT || 'assets/img/hkh-map.svg';
const W = 960, H = 520;
const bbox = { type: 'MultiPoint', coordinates: [[66.5, 21.5], [104, 21.5], [104, 38.5], [66.5, 38.5]] };
const proj = geoMercator().fitExtent([[0, 0], [W, H]], bbox).clipExtent([[-2, -2], [W + 2, H + 2]]);
const path = geoPath(proj).digits(1);
const land = JSON.parse(fs.readFileSync(`${NM}/world-atlas/land-50m.json`));
const asia = JSON.parse(fs.readFileSync(`${NM}/sane-topojson/dist/asia_50m.json`));
const landD = path(feature(land, land.objects.land));
const rivers = feature(asia, asia.objects.rivers);
const lakes = feature(asia, asia.objects.lakes);
const riverD = rivers.features.map((f) => path(f)).filter(Boolean).join('');
const lakeD = lakes.features.map((f) => path(f)).filter(Boolean).join('');
// Approximate HKH mountain arc (lat, lon) — context ribbon only
const arc = [[36.2, 70.5], [36.2, 73.5], [35.4, 76.0], [33.6, 78.0], [31.4, 79.6], [29.6, 81.8], [28.6, 84.0], [27.9, 86.8], [27.8, 89.4], [28.2, 92.0], [28.8, 95.2], [28.3, 97.6], [27.2, 99.4]];
const arcD = 'M' + arc.map(([la, lo]) => proj([lo, la]).map((v) => v.toFixed(1)).join(' ')).join('L');
const P = (la, lo) => proj([lo, la]).map((v) => +v.toFixed(1));
const labels = [
  ['PAKISTAN', 29.6, 69.6], ['INDIA', 23.6, 79.5], ['NEPAL', 28.25, 83.6], ['CHINA', 34.4, 92.5],
  ['BANGLADESH', 23.4, 90.1], ['BHUTAN', 27.45, 90.4], ['MYANMAR', 23.2, 95.8],
];
const rlabels = [['Indus', 31.3, 71.4, -60], ['Ganges', 25.4, 83.2, 12], ['Brahmaputra', 26.6, 92.1, -4], ['Yarlung Tsangpo', 29.6, 87.0, 2], ['Salween', 25.0, 98.4, 76], ['Mekong', 24.6, 100.6, 68]];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Palatino Linotype, Palatino, Book Antiqua, Georgia, serif">
<rect width="${W}" height="${H}" fill="#EAF2F8"/>
<path d="${landD}" fill="#FBFCFB" stroke="#C9D6DF" stroke-width="0.8"/>
<path d="${arcD}" fill="none" stroke="#D8CDB8" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" opacity="0.45"/>
<path d="${arcD}" fill="none" stroke="#BFAF92" stroke-width="1" stroke-dasharray="2 5" stroke-linecap="round" opacity="0.8"/>
<path d="${riverD}" fill="none" stroke="#8DB9D8" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round"/>
<path d="${lakeD}" fill="#CFE2F0" stroke="#8DB9D8" stroke-width="0.6"/>
<g fill="#8A98A3" font-size="12" letter-spacing="2.5" text-anchor="middle">
${labels.map(([t, la, lo]) => { const [x, y] = P(la, lo); return `<text x="${x}" y="${y}">${t}</text>`; }).join('\n')}
</g>
<g fill="#5F93B8" font-size="11.5" text-anchor="middle">
${rlabels.map(([t, la, lo, r]) => { const [x, y] = P(la, lo); return `<text x="${x}" y="${y}" transform="rotate(${r} ${x} ${y})">${t}</text>`; }).join('\n')}
</g>
${(() => { const a = P(33.6, 78.0), b = P(31.4, 79.6); const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" font-size="11.5" fill="#8C7A5C" letter-spacing="1.6" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})">HINDU KUSH HIMALAYA</text>`; })()}
</svg>`;
fs.writeFileSync(OUT, svg);
const basins = { indus: [35.8, 74.6], koshi: [27.3, 86.9], brahmaputra: [27.4, 94.4], salween: [26.4, 99.2] };
console.log(JSON.stringify(Object.fromEntries(Object.entries(basins).map(([k, [la, lo]]) => [k, P(la, lo)]))));
console.log('svg bytes', svg.length);
