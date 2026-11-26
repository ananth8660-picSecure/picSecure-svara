"""Checks Svara's offline panchangam against PyEphem (independent VSOP87/ELP2000 code). pip install ephem
python3 tools/panchangam/check.py → max errors; fails if Moon > 0.03°, Sun > 0.01°, sunrise > 2 min, tithi end > 4 min."""
import ephem, json, math, random, subprocess, sys, tempfile, os
random.seed(1)
T0 = 1577836800000  # 2020-01-01
times = [T0 + random.random() * 16 * 365.25 * 86400000 for _ in range(1500)]
places = [(14.443, 79.987), (17.385, 78.487), (28.614, 77.209), (8.524, 76.937), (26.144, 91.736)]
days = [[T0 + random.random() * 16 * 365.25 * 86400000, *random.choice(places)] for _ in range(120)]
f = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False); json.dump({'times': times, 'days': days}, f); f.close()
ours = json.loads(subprocess.check_output(['node', os.path.join(os.path.dirname(__file__), 'dump.mjs'), f.name]))
def edate(ms): return ephem.Date(ms / 86400000 + 2440587.5 - 2415020.0)
def lon(body, ms):
    d = edate(ms); body.compute(d, epoch=d)
    return math.degrees(ephem.Ecliptic(ephem.Equatorial(body.g_ra, body.g_dec, epoch=d), epoch=d).lon)
def ang(a, b): return abs((a - b + 180) % 360 - 180)
sun, moon = ephem.Sun(), ephem.Moon()
es = max(ang(lon(sun, t), o[0]) for t, o in zip(times, ours['lon']))
em = max(ang(lon(moon, t), o[1]) for t, o in zip(times, ours['lon']))
def elong(ms): return (lon(moon, ms) - lon(sun, ms)) % 360
rise_err = tend_err = 0
for (t, lat, lo), o in zip(days, ours['days']):
    obs = ephem.Observer(); obs.lat, obs.lon = str(lat), str(lo); obs.pressure = 0; obs.horizon = '-0:34'
    obs.date = edate(o['rise'] - 3 * 3600000)
    r = obs.next_rising(sun); rise_err = max(rise_err, abs((r - edate(o['rise'])) * 1440))
    obs.date = edate(o['set'] - 3 * 3600000)
    s = obs.next_setting(sun); rise_err = max(rise_err, abs((s - edate(o['set'])) * 1440))
    target = ((o['tithi'] + 1) * 12) % 360
    a, b = o['tend'] - 4 * 3600000, o['tend'] + 4 * 3600000   # bisection on ephem's elongation
    f = lambda ms: (elong(ms) - target + 180) % 360 - 180
    for _ in range(40):
        m = (a + b) / 2
        if f(m) < 0: a = m
        else: b = m
    tend_err = max(tend_err, abs((a - o['tend']) / 60000))
print(f'Sun max error {es:.4f}°  Moon max error {em:.4f}°  sunrise/sunset max {rise_err:.2f} min  tithi end max {tend_err:.2f} min')
ok = es < 0.01 and em < 0.03 and rise_err < 2 and tend_err < 4
print('PASS' if ok else 'FAIL'); sys.exit(0 if ok else 1)
