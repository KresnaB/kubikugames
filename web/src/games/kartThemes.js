// Tema lintasan: warna, hiasan, tengaran, dan rintangan bergerak
import { cubeTree, roundTree, flowers, bush, dice, blocks, palm, parasol, boat, fern, totem, bamboo, paddy, hut, scarecrow, cactus, rocks, obelisk, tent, pine, snowman, chalet, crystal, lapis, ondeonde, permen, donut, tumpeng, stall, lampion, tower, candi, volcano, pyramids, icePeaks, lapisTower, lighthouse, statue, pedestal, bianglala, wheelLegs, balon, kincir, gumpalan, istana, M, INK, WHITE } from './kartProps.js'

import gua from './kartTema/gua.js'
import tambang from './kartTema/tambang.js'
import kawah from './kartTema/kawah.js'
import karang from './kartTema/karang.js'
import bakau from './kartTema/bakau.js'
import apung from './kartTema/apung.js'
import kota from './kartTema/kota.js'
import bandara from './kartTema/bandara.js'
import stasiun from './kartTema/stasiun.js'
import bulan from './kartTema/bulan.js'
import orbit from './kartTema/orbit.js'
import mars from './kartTema/mars.js'
import teh from './kartTema/teh.js'
import danau from './kartTema/danau.js'
import savana from './kartTema/savana.js'
import keraton from './kartTema/keraton.js'
import benteng from './kartTema/benteng.js'
import angker from './kartTema/angker.js'
import pabrik from './kartTema/pabrik.js'
import meja from './kartTema/meja.js'
import dapur from './kartTema/dapur.js'
import stadion from './kartTema/stadion.js'
import buah from './kartTema/buah.js'
import waterpark from './kartTema/waterpark.js'

/** props: [geometri|{geo,glow}, jumlah, jarak min dari pagar, jarak maks, skala min, skala maks, jari-jari] */
export const THEMES = {
  gua, tambang, kawah, karang, bakau, apung, kota, bandara, stasiun, bulan, orbit, mars, teh, danau, savana, keraton, benteng, angker, pabrik, meja, dapur, stadion, buah, waterpark,
  sirkuit: {
    sky: ['#2f9cf4', '#8fdcff', '#e8fbff'], hemi: ['#ffffff', '#9fd68a', 1.9], sun: ['#fff2d0', 2.4, [60, 90, 40]], fog: ['#c9f0ff', 170, 620],
    ground: ['#7fd858', '#68c94a', '#a4e76c'], hill: 13, base: 0, maxY: 99, water: ['#4fc9f2', -3.2],
    road: { a: '#77719a', b: '#6d678f', line: '#fff3d9', style: 'aspal' }, kerb: ['#ff5a5f', '#fffdf5'], side: '#8edb63', slab: '#c98f54',
    rail: ['#ff5a5f', '#ffc928', '#2f8bff', '#fffdf5'], railGeo: 'block', cloud: '#ffffff', amb: null,
    mover: (r) => M.bola(r),
    props: () => [[cubeTree('#3fae4c', '#62cf5b'), 90, 6, 90, 0.9, 1.5, 3], [cubeTree('#ff9ac7', '#ffc3dd'), 34, 6, 60, 0.8, 1.2, 3], [flowers(['#ff5fb0', '#ffc928', '#ffffff', '#ff5a5f', '#a45bff']), 110, 2, 30, 0.8, 1.3, 1.5], [blocks(), 14, 5, 40, 0.9, 1.5, 6], [dice('#fffdf5', INK), 12, 5, 36, 0.7, 1.4, 4], [dice('#ffc928', INK), 8, 5, 36, 0.7, 1.2, 4], [bush('#4fb94a', '#6fd45f'), 60, 3, 40, 0.8, 1.3, 2]],
    land: () => [[pedestal(), 16, 1], [statue(), 16, 0, 1], [blocks(), 14, 3.2]],
  },
  pantai: {
    sky: ['#18a7ee', '#79dcf7', '#fff4d2'], hemi: ['#ffffff', '#ffe0a0', 1.9], sun: ['#fff0c4', 2.5, [-70, 90, 30]], fog: ['#cdf3f7', 190, 640],
    ground: ['#ffe5a6', '#f8d68c', '#8fd45a'], hill: 9, base: -4.5, maxY: 7, water: ['#1cc3d6', -0.4],
    road: { a: '#d39a5f', b: '#c4894f', line: '#fff3d9', style: 'papan' }, kerb: ['#19c9b0', '#fffdf5'], side: '#ffe5a6', slab: '#9a6a3c',
    rail: ['#fffdf5', '#19c9b0'], railGeo: 'post', cloud: '#ffffff', amb: null,
    mover: () => M.kepiting(),
    props: () => [[palm(), 130, 3, 55, 0.8, 1.35, 1.5], [parasol('#ff5a5f', '#fffdf5'), 26, 2, 22, 0.9, 1.1, 3.4], [parasol('#ffc928', '#2f8bff'), 22, 2, 22, 0.9, 1.1, 3.4], [bush('#4fb94a', '#7fd45f'), 60, 3, 40, 0.7, 1.2, 2], [rocks('#b9a58a', '#cdbb9e'), 36, 3, 60, 0.7, 1.6, 3], [boat(), 22, 26, 130, 1.1, 1.7, 9, 'air']],
    land: () => [[lighthouse(), 10, 1.5], [lighthouse(), 10, 1.2]],
  },
  jungle: {
    sky: ['#3f9f8f', '#a5e3b4', '#f4fbc9'], hemi: ['#f4ffe0', '#5f9a55', 1.8], sun: ['#fff3bd', 2.3, [50, 90, -50]], fog: ['#b7e3b5', 120, 480],
    ground: ['#45a34a', '#358a40', '#74bd4c'], hill: 24, base: 3, maxY: 99, water: ['#3fb8a0', -1],
    road: { a: '#a3ab93', b: '#8f9882', line: '#7d876f', style: 'batu' }, kerb: ['#d9a441', '#6f7b69'], side: '#5aa94a', slab: '#7f8b78',
    rail: ['#96a28d', '#7f8b78', '#8b9785'], railGeo: 'stone', cloud: '#f4fbe0', amb: { n: 130, color: '#ffe98a', size: 26, vel: [1.2, 0.5, 0.8] },
    mover: (r) => M.batu(r),
    props: () => [[roundTree('#2f8a45', '#4fae4c'), 170, 4, 80, 1, 2, 3], [fern('#4fb94a', '#7fcf4f'), 170, 1.5, 26, 0.8, 1.7, 1.4], [palm(), 40, 4, 40, 1, 1.5, 2], [totem(), 26, 2.5, 12, 0.9, 1.4, 2], [rocks('#7f8b78', '#96a28d'), 40, 3, 50, 0.8, 1.8, 3], [flowers(['#ff5fb0', '#ff8a2b', '#a45bff']), 60, 2, 20, 1, 1.5, 1.5]],
    land: () => [[candi(), 20, 1.6], [candi(), 20, 0.95], [candi(), 18, 0.7]],
  },
  dirt: {
    sky: ['#4aa8ec', '#aee0f7', '#ffeec9'], hemi: ['#ffffff', '#a8cf70', 1.8], sun: ['#ffe9b8', 2.5, [-60, 80, -40]], fog: ['#dcefdc', 170, 620],
    ground: ['#92d450', '#74bd42', '#c5e56a'], hill: 26, base: 0, maxY: 99, steps: 2.6, water: ['#7fc9d8', -3],
    road: { a: '#b87444', b: '#a5653a', line: '#8a5230', style: 'tanah' }, kerb: ['#f3e1b8', '#8a5a34'], side: '#9c7a42', slab: '#7a4d2b',
    rail: ['#c9d45a', '#a8b83f'], railGeo: 'log', cloud: '#ffffff', amb: null,
    mover: () => M.kerbau(),
    props: () => [[paddy(), 330, 2, 60, 1, 1.5, 2], [bamboo(), 60, 5, 60, 0.9, 1.4, 2.5], [palm(), 50, 4, 70, 0.9, 1.4, 2], [hut(), 20, 4, 40, 0.9, 1.3, 4], [scarecrow(), 28, 2, 20, 0.9, 1.2, 1.5], [bush('#5fae3f', '#82c950'), 40, 3, 40, 0.8, 1.3, 2]],
    land: () => [[volcano(), 40, 1, 0, 'jauh'], [hut(), 8, 2.4]],
  },
  desert: {
    sky: ['#ff8a5c', '#ffbf7a', '#ffe9b5'], hemi: ['#fff1da', '#f0a860', 1.8], sun: ['#ffd79a', 2.6, [80, 60, 50]], fog: ['#ffdba0', 160, 620],
    ground: ['#f4bd68', '#eaa952', '#ffd68e'], hill: 20, base: 1, maxY: 99, water: ['#2fc4b8', -4],
    road: { a: '#c08457', b: '#b2774c', line: '#ffe3ae', style: 'batu' }, kerb: ['#2aa9a1', '#fff0cf'], side: '#f8cd82', slab: '#c98a4e',
    rail: ['#f0bb76', '#d99a56'], railGeo: 'stone', cloud: '#fff0d8', amb: { n: 110, color: '#ffe3ae', size: 14, vel: [9, 0.2, 5] },
    mover: (r) => M.semak(r),
    props: () => [[cactus(), 110, 3, 80, 0.7, 1.4, 2], [rocks('#d98f52', '#c67c42'), 90, 3, 90, 0.8, 2.4, 3], [obelisk(), 20, 3, 24, 0.9, 1.4, 2], [tent('#e0533d', '#fff0cf'), 14, 5, 40, 1, 1.5, 5], [palm(), 34, 4, 40, 0.8, 1.2, 2]],
    land: () => [[pyramids(), 44, 1], [pyramids(), 40, 0.6], [obelisk(), 6, 2.6]],
  },
  salju: {
    sky: ['#3f8fe6', '#a4d4fa', '#f2faff'], hemi: ['#ffffff', '#b9d5f5', 2.0], sun: ['#fff6e0', 2.0, [-50, 70, 60]], fog: ['#dceefc', 130, 520],
    ground: ['#f7fbff', '#e2effc', '#ffffff'], hill: 30, base: 4, maxY: 99, water: null,
    road: { a: '#a5cdec', b: '#93bfe3', line: '#e9f7ff', style: 'es' }, kerb: ['#e8506a', '#fffdf5'], side: '#eaf4ff', slab: '#7fa8d1',
    rail: ['#ffffff', '#cfe4f9'], railGeo: 'block', cloud: '#ffffff', amb: { n: 420, color: '#ffffff', size: 20, vel: [3, -9, 2] },
    mover: (r) => M.salju(r),
    props: () => [[pine(), 210, 4, 90, 0.8, 1.6, 2.6], [snowman(), 22, 2.5, 16, 0.8, 1.2, 2], [crystal(), 60, 2, 30, 0.8, 1.7, 1.8], [chalet(), 16, 6, 45, 1, 1.4, 5], [rocks('#8fa9c8', '#b7cde6'), 40, 3, 60, 0.8, 2, 3]],
    land: () => [[icePeaks(), 46, 1, 0, 'jauh'], [chalet(), 9, 2]],
  },
  kue: {
    sky: ['#ff8cc6', '#ffc4de', '#fff3dc'], hemi: ['#ffffff', '#ffc2dd', 2.0], sun: ['#fff0d6', 2.2, [60, 80, -40]], fog: ['#ffdcea', 160, 600],
    ground: ['#a9e58c', '#8fd97a', '#ffb7d8'], hill: 16, base: 1, maxY: 24, steps: 3.2, water: ['#ff7fae', -2.4],
    road: { a: '#8a5340', b: '#7d4937', line: '#fff0cf', style: 'cokelat' }, kerb: ['#ff8ac4', '#fffdf5'], side: '#fff0cf', slab: '#d98a4f',
    rail: ['#ff8ac4', '#8ed96f', '#fffdf5'], railGeo: 'log', cloud: '#fff5fb', amb: { n: 90, color: '#ffffff', size: 16, vel: [1.5, -2.5, 1] },
    mover: (r) => M.klepon(r),
    props: () => [[lapis(['#ff8ac4', WHITE, '#8ed96f', WHITE, '#ff8ac4']), 50, 4, 60, 0.8, 1.7, 4], [ondeonde(), 40, 3, 50, 0.6, 1.4, 2.5], [permen('#ff5a5f', WHITE), 46, 2.5, 50, 0.8, 1.4, 2], [permen('#3fd6f2', '#ffd23d'), 40, 2.5, 50, 0.8, 1.4, 2], [donut('#ff8ac4'), 30, 4, 50, 0.8, 1.6, 3.5], [donut('#7a4632'), 24, 4, 50, 0.8, 1.6, 3.5], [cubeTree('#ffb7d8', '#ffd6e8', '#fff0cf'), 50, 5, 70, 0.8, 1.3, 3], [tumpeng(), 9, 8, 40, 0.8, 1.2, 8]],
    land: () => [[lapisTower(), 14, 1.5], [tumpeng(), 8, 2.6], [lapisTower(), 14, 1]],
  },
  neon: {
    night: 1,
    sky: ['#0b0630', '#35136b', '#8f2f86'], hemi: ['#d6ccff', '#6a4ab8', 2.3], sun: ['#dcd6ff', 1.9, [-40, 90, 50]], fog: ['#4c1d74', 130, 520],
    ground: ['#3a2f6e', '#33285f', '#463a80'], hill: 10, base: 1, maxY: 9, water: null,
    road: { a: '#4d4780', b: '#443e74', line: '#ffe08a', style: 'aspal' }, kerb: ['#ff4fa3', '#3fd6f2'], side: '#4b3f86', slab: '#5b4da6',
    rail: ['#6c5bd0', '#ff4fa3', '#3fd6f2'], railGeo: 'post', cloud: '#5a3a9a', amb: { n: 140, color: '#ffd98a', size: 22, vel: [0.6, 1.4, 0.5] },
    mover: () => M.gerobak(),
    props: () => [[stall('#ff5a5f', '#7a4bd0'), 34, 3, 14, 0.95, 1.2, 4], [stall('#ffc928', '#2f8bff'), 34, 3, 14, 0.95, 1.2, 4], [lampion(), 70, 1.5, 10, 0.9, 1.2, 1.5], [tower('#41357f', '#ffd98a', '#3fd6f2'), 46, 18, 110, 0.9, 2, 7], [tower('#4a2f7a', '#ff8ac4', '#ffd98a'), 36, 18, 110, 0.9, 1.8, 7], [cubeTree('#3f7a6a', '#4f9a80'), 40, 4, 40, 0.8, 1.2, 3]],
    land: () => [[wheelLegs(), 20, 1.5], ['bianglala', 20, 1.5, 1]],
  },
  langit: {
    sky: ['#5b7bf0', '#b9c6ff', '#ffe3ee'], hemi: ['#ffffff', '#cdbcff', 2.0], sun: ['#fff0d2', 2.3, [70, 80, 40]], fog: ['#e4e6ff', 200, 700],
    ground: ['#9be58a', '#7fd67c', '#c8f29a'], hill: 7, base: -24, maxY: 99, water: ['#f1eeff', -7],
    road: { a: '#8f8ad0', b: '#837dc6', line: '#fffdf5', style: 'aspal' }, kerb: ['#ffd23d', '#fffdf5'], side: '#b7f0a0', slab: '#c9a2e8',
    rail: ['#ffffff', '#cfc4ff', '#ffc4de'], railGeo: 'log', cloud: '#ffffff', amb: { n: 110, color: '#ffffff', size: 18, vel: [4, 0.6, 2] },
    mover: () => M.mendung(),
    props: () => [[cubeTree('#ffa9d0', '#ffd0e4', '#c08a6a'), 90, 4, 50, 0.8, 1.4, 3], [cubeTree('#8fe0a0', '#b8f2b4'), 60, 4, 50, 0.8, 1.3, 3], [kincir('#ff5fb0', '#3fd6f2'), 60, 2, 16, 0.8, 1.3, 1.6], [flowers(['#ff5fb0', '#ffc928', '#ffffff', '#8f7bff']), 110, 2, 24, 0.8, 1.3, 1.5], [crystal(), 40, 3, 30, 0.8, 1.5, 1.8], [gumpalan(), 90, 24, 150, 1, 3, 7, 'air'], [balon('#ff5a5f', '#fff3d9'), 9, 24, 120, 1, 1.8, 7, 'air'], [balon('#8f7bff', '#ffd23d'), 9, 24, 120, 1, 1.8, 7, 'air']],
    land: () => [[istana(), 17, 1.5], [istana(), 17, 1]],
  },
}
