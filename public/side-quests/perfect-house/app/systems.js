/* H house: building systems drawn over the floor plans. Positions in feet, same grid as house.js. */
var SYS = {
  lift: [51, 24, 56, 29],
  /* heat-pump systems: which rooms each one serves */
  air: [
    { n: 'Parents’ wing', c: '#ffd27a', rooms: ['mbed', 'mbath', 'mclo', 'sit', 'sbed', 'sbath', 'sclo', 'storm', 'glaun', 'rhall', 'lounge'] },
    { n: 'Gathering room, entry, gallery', c: '#ff8a5c', rooms: ['stair', 'genkan', 'living', 'powder', 'mud', 'ustair', 'gallery', 'void'] },
    { n: 'Kitchen wing', c: '#8fd6dc', rooms: ['pantry', 'mech', 'kitchen', 'dining'] },
    { n: 'Main suite and study', c: '#d5b3ff', rooms: ['study', 'laundry', 'whall', 'store', 'his', 'arm', 'pbath', 'hers', 'pbed'] },
    { n: 'Kids’ wing', c: '#b5d99c', rooms: ['ehall', 'batha', 'bathb', 'movie', 'snack', 'play', 'playc', 'linen', 'k1', 'k1c', 'sport', 'k2', 'k2c', 'kstore', 'k3', 'k3c'] },
    { n: 'AV room, own small unit', c: '#ffffff', rooms: ['av'] }],
  /* indoor units above lowered hall ceilings (u), fresh-air units (f), outdoor units (o) */
  units: {
    ground: [['u', 22, 49, '1'], ['u', 51.5, 31.5, '2'], ['u', 77, 39, '3'], ['f', 77, 36, 'F'], ['o', 82.4, 37, ''], ['o', 82.4, 40.4, ''], ['o', 82.4, 43.8, ''], ['o', -2.4, 38, ''], ['o', -2.4, 41.4, ''], ['o', -2.4, 4, '']],
    upper: [['u', 22, 30, '4'], ['u', 58, 20, '5'], ['u', 58, 50, '5'], ['f', 22, 24, 'F'], ['u', 22.4, 3.4, 'AV']] },
  /* hot water, batteries, panel, car chargers */
  power: {
    ground: [['w', 75.6, 35.4, ''], ['w', 15.6, 43.6, ''], ['b', 62.4, 33.2, ''], ['b', 65, 33.2, 'Batteries'], ['b', 67.6, 33.2, ''], ['p', 72.4, 33.2, 'Panel'], ['e', 56.9, 6, 'Car charger'], ['e', 56.9, 17, 'Car charger'], ['e', 56.9, 28, '']],
    upper: [] },
  /* cameras: x, y, looking direction in degrees (0 = toward the pool, 90 = east) */
  cams: {
    ground: [[44.5, 23.3, 180, 'Doorbell'], [25.6, 1, 60], [-0.9, -0.9, 45], [-0.9, 35, 0], [-0.9, 70.9, 100], [80.9, 70.9, 260], [80.9, -0.9, 20], [81, 17, 90], [40, 72.6, 0], [57, 33, 150, 'Garage']],
    upper: [[13, 38, 150, 'Armory']],
    yard: [[95, -44, 180, 'Drive gate'], [44, -44, 180, 'Walk gate'], [17.6, 92, 90, 'Pool'], [17.6, 111.4, 60, 'Lawn']] },
  /* Wi-Fi points: indoor (i) on ceilings, outdoor (o) */
  wifi: {
    ground: [['i', 12, 24], ['i', 12, 60], ['i', 38, 31.6], ['i', 66, 48], ['i', 68, 17], ['o', 40, 60], ['o', 40, 22.4], ['o', 82, 26]],
    upper: [['i', 18, 17], ['i', 12, 58], ['i', 58, 18], ['i', 58, 50]],
    yard: [['o', 8, 96]] },
  rack: [19, 3.4],
  /* one shade per 8 ft of glass; windows under 3 ft tall (high bath windows) get none */
  shades(l) { const out = []; for (const w of l.wins) { if (w.hi - w.lo < 3) continue; const n = Math.ceil((w.b - w.a) / 8), d = (w.b - w.a) / n; for (let i = 0; i < n; i++) out.push([w.o, w.at, w.a + i * d, w.a + (i + 1) * d]); } return out; }
};
SYS.count = { shades: SYS.shades(H.levels.ground).length + SYS.shades(H.levels.upper).length, cams: SYS.cams.ground.length + SYS.cams.upper.length + SYS.cams.yard.length, wifi: SYS.wifi.ground.length + SYS.wifi.upper.length + SYS.wifi.yard.length };
