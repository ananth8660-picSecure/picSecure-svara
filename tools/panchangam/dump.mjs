// node tools/panchangam/dump.mjs <times.json> → our Sun/Moon longitudes, sunrise/sunset and tithi ends (for check.py)
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
const out = new URL('../../node_modules/.cache/panchangam.mjs', import.meta.url);
await build({ entryPoints: [new URL('../../src/app/core/panchangam.ts', import.meta.url).pathname], bundle: true, format: 'esm', outfile: out.pathname, logLevel: 'error' });
const P = await import(out.href + '?' + Date.now());
const { times, days } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const res = {
  lon: times.map(t => [P.sunLon(t), P.moonLon(t), P.ayanamsa(t)]),
  days: days.map(([t, lat, lon]) => { const p = P.panchangam(t, lat, lon, 'en'); return { rise: p.sunrise, set: p.sunset, tithi: p.tithi.index, tend: p.tithi.ends, nak: p.nakshatra.index, nend: p.nakshatra.ends, masa: p.masa, samvat: p.samvatsara, vaara: p.vaara }; })
};
console.log(JSON.stringify(res));
