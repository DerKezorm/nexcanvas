/**
 * Tech and devices: remote, headphones, watches and clocks, cameras, games, batteries and charging, robot and drone,
 * old media, storage and chips, satellite and radio, keyboard and mouse, household appliances and gadgets. Computers,
 * phones, tablets, printers, TVs and smart speakers are in the network package.
 */
import { BELOW, circle, ellipse, mark, path, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'tech', name: { de: 'Technik und Geräte', en: 'Tech and devices' } }

const BLUE = '#60a5fa'
const SKY = '#93c5fd'
const LIGHT = '#bfdbfe'
const RED = '#f87171'
const CORAL = '#ff8a70'
const ORANGE = '#fb923c'
const PEACH = '#fdba74'
const GOLD = '#fbbf24'
const SAND = '#fde68a'
const GREEN = '#4ade80'
const TEAL = '#2dd4bf'
const VIOLET = '#a78bfa'
const PINK = '#f472b6'
const GREY = '#a1a1aa'
const DARK = '#3f3f46'

/** A device of fixed proportions, its name below. */
const item = (id: string, de: string, en: string, vw: number, vh: number, fill: string, elements: ShapeElement[], words: string[]): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  keep: true,
  elements,
  text: BELOW,
  fill,
})

const dot = (cx: number, cy: number, r: number, f: 'line' | 'ink' | 'paper' = 'line') => circle(cx, cy, r, { f, s: 'none' })
/** A thin line on paper. */
const faint = (d: string, w = 1.5) => path(d, { f: 'none', s: 'soft', w })
/** A point at radius r and angle a (radians, 0 = right) around cx, cy. */
const at = (cx: number, cy: number, r: number, a: number): [number, number] => [Math.round((cx + Math.cos(a) * r) * 10) / 10, Math.round((cy + Math.sin(a) * r) * 10) / 10]
/** A plus-shaped direction pad around cx, cy: arms of length `arm` from the middle, `half` wide on each side. */
const dpad = (cx: number, cy: number, arm: number, half: number, f: 'line' | 'paper' = 'line') =>
  path(through([[cx - half, cy - arm], [cx + half, cy - arm], [cx + half, cy - half], [cx + arm, cy - half], [cx + arm, cy + half], [cx + half, cy + half], [cx + half, cy + arm], [cx - half, cy + arm], [cx - half, cy + half], [cx - arm, cy + half], [cx - arm, cy - half], [cx - half, cy - half]]), { f, s: f === 'line' ? 'none' : 'line', w: 1.2 })
/** A lightning bolt from its top tip, s units tall per 24. */
const bolt = (x: number, y: number, s: number, f: 'paper' | 'ink' | 'line' = 'paper') =>
  path(`M${x + 9 * s} ${y}L${x} ${y + 13 * s}H${x + 7 * s}L${x + 4 * s} ${y + 24 * s}L${x + 14 * s} ${y + 9 * s}H${x + 7 * s}Z`, { f, s: 'none' })
/** A battery lying down with `bars` of four charge bars. */
const battery = (bars: number): ShapeElement[] => [
  rect(84, 13, 8, 18, { rx: 2, f: 'line', s: 'none' }),
  rect(0, 0, 86, 44, { rx: 8, f: 'paper', w: 2.5 }),
  ...Array.from({ length: bars }, (_, i) => rect(7 + i * 18.5, 7, 15, 30, { rx: 3 })),
]

// ---------- Personal gadgets ----------

const personal: ShapeDef[] = [
  item('remote', 'Fernbedienung', 'Remote control', 32, 86, GREY, [
    rect(0, 0, 32, 86, { rx: 10 }),
    dot(16, 11, 4),
    circle(16, 33, 11, { f: 'paper' }),
    circle(16, 33, 4.5),
    ...[55, 66, 77].flatMap((y) => [dot(10, y, 3.2), dot(22, y, 3.2)]),
  ], ['fernbedienung', 'remote', 'tv', 'zappen', 'tasten']),
  item('headphones', 'Kopfhörer', 'Headphones', 80, 74, VIOLET, [
    path('M4 46A36 36 0 0 1 76 46H68A28 28 0 0 0 12 46Z'),
    rect(16, 42, 10, 28, { rx: 4, f: 'soft' }),
    rect(54, 42, 10, 28, { rx: 4, f: 'soft' }),
    rect(0, 36, 20, 38, { rx: 9 }),
    rect(60, 36, 20, 38, { rx: 9 }),
  ], ['kopfhoerer', 'headphones', 'musik', 'hoeren', 'audio']),
  item('earbuds', 'Ohrhörer', 'Earbuds', 70, 90, LIGHT, [
    stroke('M17 32C17 50 35 52 35 66M53 32C53 50 35 52 35 66', 2.5),
    rect(13, 22, 8, 14, { rx: 3 }),
    rect(49, 22, 8, 14, { rx: 3 }),
    circle(7, 14, 6, { f: 'soft' }),
    circle(63, 14, 6, { f: 'soft' }),
    circle(17, 16, 12),
    circle(53, 16, 12),
    rect(30, 64, 10, 14, { rx: 3 }),
    rect(33, 78, 4, 11, { rx: 1, f: 'line', s: 'none' }),
  ], ['ohrhoerer', 'earbuds', 'in-ear', 'kopfhoerer', 'kabel']),
  item('wristwatch', 'Armbanduhr', 'Wristwatch', 62, 90, GOLD, [
    rect(16, 0, 28, 90, { rx: 4 }),
    rect(55, 41, 7, 8, { rx: 2 }),
    circle(30, 45, 26),
    circle(30, 45, 20, { f: 'paper' }),
    stroke('M30 29V32M30 58V61M14 45H17M43 45H46', 2),
    stroke('M30 45V34M30 45L38 50', 2.5),
    dot(30, 45, 2.5),
    mark('M30 76V78M30 84V86', 3),
  ], ['uhr', 'armbanduhr', 'watch', 'zeit', 'time']),
  item('smartwatch', 'Smartwatch', 'Smartwatch', 54, 90, DARK, [
    rect(11, 0, 28, 90, { rx: 4 }),
    rect(46, 34, 6, 14, { rx: 2 }),
    rect(2, 18, 46, 54, { rx: 12 }),
    rect(8, 24, 34, 42, { rx: 7, f: 'paper', w: 1.2 }),
    stroke('M12 47H18L22 38L27 55L31 44H38', 2),
  ], ['smartwatch', 'uhr', 'fitness', 'puls', 'wearable']),
  item('alarm-clock', 'Wecker', 'Alarm clock', 76, 80, RED, [
    circle(15, 15, 12),
    circle(61, 15, 12),
    stroke('M38 14V8', 3),
    dot(38, 6, 4),
    stroke('M20 66L11 78M56 66L65 78', 4),
    circle(38, 44, 30),
    circle(38, 44, 23, { f: 'paper' }),
    stroke('M38 25V29M38 59V63M19 44H23M53 44H57', 2),
    stroke('M38 44V31M38 44L48 49', 2.5),
    dot(38, 44, 2.5),
  ], ['wecker', 'alarm', 'clock', 'aufstehen', 'morgen']),
  item('flashlight', 'Taschenlampe', 'Flashlight', 100, 52, GOLD, [
    rect(0, 15, 58, 22, { rx: 5 }),
    path('M54 14L68 4H78V48H68L54 38Z'),
    rect(76, 2, 8, 48, { rx: 3, f: 'paper' }),
    rect(20, 10, 12, 6, { rx: 2, f: 'line', s: 'none' }),
    stroke('M90 8L99 2M92 26H100M90 44L99 50', 2.5),
  ], ['taschenlampe', 'flashlight', 'torch', 'licht', 'leuchten']),
]

// ---------- Cameras and games ----------

const media: ShapeDef[] = [
  item('photo-camera', 'Fotoapparat', 'Photo camera', 90, 70, BLUE, [
    path('M26 16L32 4H58L64 16Z'),
    rect(8, 8, 14, 10, { rx: 2 }),
    rect(0, 14, 90, 56, { rx: 8 }),
    rect(70, 22, 12, 8, { rx: 2, f: 'paper', w: 1.2 }),
    circle(45, 43, 21, { f: 'paper' }),
    circle(45, 43, 13, { f: 'soft' }),
    dot(40, 38, 3.5, 'paper'),
  ], ['fotoapparat', 'kamera', 'camera', 'foto', 'photo', 'bild']),
  item('movie-camera', 'Videokamera', 'Video camera', 90, 70, GREY, [
    circle(18, 18, 16),
    circle(48, 18, 16),
    circle(18, 18, 5, { f: 'paper' }),
    circle(48, 18, 5, { f: 'paper' }),
    path('M64 46L90 34V70L64 58Z'),
    rect(0, 34, 66, 36, { rx: 6 }),
    rect(8, 42, 18, 8, { rx: 2, f: 'paper', w: 1.2 }),
  ], ['videokamera', 'film', 'video', 'kamera', 'drehen', 'movie']),
  item('handheld-console', 'Spielkonsole', 'Handheld console', 110, 60, TEAL, [
    rect(0, 0, 110, 60, { rx: 18 }),
    rect(30, 8, 50, 44, { rx: 4, f: 'paper', w: 1.2 }),
    dpad(15, 30, 9, 3),
    dot(91, 36, 4.5),
    dot(99, 24, 4.5),
  ], ['spielkonsole', 'konsole', 'console', 'spielen', 'gaming', 'videospiel']),
  item('gamepad', 'Gamepad', 'Gamepad', 100, 62, SKY, [
    path('M22 4H78C92 4 98 16 100 32C102 50 98 62 88 62C80 62 76 54 70 48H30C24 54 20 62 12 62C2 62 -2 50 0 32C2 16 8 4 22 4Z'),
    dpad(24, 27, 10, 3.5),
    circle(76, 19, 4, { f: 'paper', w: 1.2 }),
    circle(76, 35, 4, { f: 'paper', w: 1.2 }),
    circle(68, 27, 4, { f: 'paper', w: 1.2 }),
    circle(84, 27, 4, { f: 'paper', w: 1.2 }),
    mark('M44 20H48M52 20H56', 3),
  ], ['gamepad', 'controller', 'spielen', 'gaming', 'konsole']),
  item('joystick', 'Joystick', 'Joystick', 70, 84, RED, [
    rect(31, 22, 8, 36, { rx: 2, f: 'line', s: 'none' }),
    rect(46, 48, 14, 10, { rx: 3 }),
    path('M8 54H62L70 84H0Z'),
    ellipse(35, 54, 12, 4, { f: 'soft' }),
    circle(35, 18, 16),
    dot(29, 13, 4, 'paper'),
  ], ['joystick', 'steuerknueppel', 'spielen', 'retro', 'arcade']),
  item('vr-headset', 'VR-Brille', 'VR headset', 100, 54, LIGHT, [
    rect(0, 18, 12, 18, { rx: 3, f: 'line', s: 'none' }),
    rect(88, 18, 12, 18, { rx: 3, f: 'line', s: 'none' }),
    path('M8 10Q8 2 16 2H84Q92 2 92 10V44Q92 52 84 52H62C58 52 56 42 50 42C44 42 42 52 38 52H16Q8 52 8 44Z'),
    rect(16, 9, 68, 24, { rx: 7, f: 'soft' }),
  ], ['vr', 'brille', 'virtuell', 'headset', 'metaverse', 'ar']),
]

// ---------- Power and robots ----------

const power: ShapeDef[] = [
  item('battery-full', 'Akku voll', 'Battery full', 92, 44, GREEN, battery(4), ['akku', 'batterie', 'battery', 'voll', 'geladen', 'full']),
  item('battery-low', 'Akku leer', 'Battery low', 92, 44, RED, battery(1), ['akku', 'batterie', 'battery', 'leer', 'laden', 'low']),
  item('usb-cable', 'Ladekabel', 'Charging cable', 60, 90, BLUE, [
    stroke('M30 60C30 78 8 70 8 88', 3),
    rect(20, 0, 20, 16, { rx: 1, f: 'paper' }),
    rect(24, 5, 4, 4, { f: 'line', s: 'none' }),
    rect(32, 5, 4, 4, { f: 'line', s: 'none' }),
    path('M22 48H38L35 60H25Z'),
    rect(14, 14, 32, 36, { rx: 6 }),
    mark('M22 26H38M22 33H38', 1.5),
  ], ['kabel', 'ladekabel', 'usb', 'stecker', 'cable', 'charger']),
  item('power-bank', 'Powerbank', 'Power bank', 90, 52, TEAL, [
    rect(0, 0, 90, 52, { rx: 10 }),
    bolt(16, 10, 1.34),
    dot(50, 26, 3.5, 'paper'),
    dot(60, 26, 3.5, 'paper'),
    dot(70, 26, 3.5, 'paper'),
    dot(80, 26, 3.5),
  ], ['powerbank', 'akku', 'laden', 'unterwegs', 'charger']),
  item('robot', 'Roboter', 'Robot', 72, 94, SKY, [
    stroke('M36 14V7', 2.5),
    circle(36, 5, 4),
    rect(0, 56, 8, 24, { rx: 4 }),
    rect(64, 56, 8, 24, { rx: 4 }),
    rect(20, 80, 12, 14, { rx: 3 }),
    rect(40, 80, 12, 14, { rx: 3 }),
    rect(8, 22, 6, 14, { rx: 2 }),
    rect(58, 22, 6, 14, { rx: 2 }),
    rect(10, 50, 52, 34, { rx: 7 }),
    rect(14, 12, 44, 34, { rx: 9 }),
    circle(27, 27, 6, { f: 'paper' }),
    circle(45, 27, 6, { f: 'paper' }),
    dot(27, 27, 2.5),
    dot(45, 27, 2.5),
    mark('M28 38H44', 2.5),
    rect(22, 58, 28, 14, { rx: 3, f: 'paper', w: 1.2 }),
    dot(29, 65, 2.6),
    dot(36, 65, 2.6),
    dot(43, 65, 2.6),
  ], ['roboter', 'robot', 'ki', 'ai', 'bot', 'automatisierung']),
  item('drone', 'Drohne', 'Drone', 100, 56, ORANGE, [
    stroke('M38 36L32 52M62 36L68 52M26 52H38M62 52H74', 3),
    rect(20, 17, 60, 6, { rx: 3 }),
    stroke('M16 10V14M84 10V14', 2.5),
    ellipse(16, 6, 16, 4, { f: 'soft' }),
    ellipse(84, 6, 16, 4, { f: 'soft' }),
    rect(8, 13, 16, 13, { rx: 4 }),
    rect(76, 13, 16, 13, { rx: 4 }),
    circle(50, 42, 7),
    dot(50, 43, 3),
    rect(30, 13, 40, 25, { rx: 10 }),
    circle(50, 25, 4, { f: 'paper' }),
  ], ['drohne', 'drone', 'quadcopter', 'fliegen', 'luftbild']),
  item('walkie-talkie', 'Funkgerät', 'Walkie-talkie', 46, 88, ORANGE, [
    rect(30, 0, 8, 26, { rx: 3 }),
    rect(10, 16, 10, 8, { rx: 2 }),
    rect(0, 40, 6, 18, { rx: 2 }),
    rect(4, 22, 40, 66, { rx: 8 }),
    rect(10, 30, 28, 14, { rx: 2, f: 'paper', w: 1.2 }),
    mark('M14 54H34M14 61H34M14 68H34M14 75H34', 2),
  ], ['funkgeraet', 'walkie-talkie', 'funk', 'radio', 'sprechfunk']),
]

// ---------- Media and storage ----------

const storage: ShapeDef[] = [
  item('radio', 'Radio', 'Radio', 90, 70, PEACH, [
    stroke('M68 18L81 4', 2.5),
    dot(82, 3, 3),
    rect(0, 16, 90, 54, { rx: 8 }),
    circle(26, 43, 18, { f: 'paper' }),
    circle(26, 43, 10, { f: 'soft' }),
    dot(26, 43, 3),
    rect(52, 26, 30, 14, { rx: 2, f: 'paper', w: 1.2 }),
    faint('M56 33H78', 1.2),
    stroke('M64 28V38', 2),
    circle(58, 56, 6),
    circle(76, 56, 6),
  ], ['radio', 'empfaenger', 'ukw', 'musik', 'sender']),
  item('record-player', 'Plattenspieler', 'Record player', 96, 76, SAND, [
    rect(0, 0, 96, 76, { rx: 6 }),
    circle(40, 38, 32, { f: 'line' }),
    circle(40, 38, 23, { f: 'none', s: 'paper', w: 1 }),
    circle(40, 38, 10),
    dot(40, 38, 2, 'paper'),
    stroke('M82 14V46L66 58', 3),
    path(through([[63, 52], [71, 57], [67, 64], [59, 58]]), { f: 'line', s: 'none' }),
    circle(82, 14, 6, { f: 'paper' }),
    circle(84, 64, 5, { f: 'paper' }),
  ], ['plattenspieler', 'schallplatte', 'vinyl', 'record', 'musik']),
  item('cassette', 'Kassette', 'Cassette', 96, 62, PINK, [
    rect(0, 0, 96, 62, { rx: 6 }),
    rect(8, 6, 80, 32, { rx: 3, f: 'paper' }),
    rect(24, 13, 48, 20, { rx: 10, f: 'soft' }),
    circle(36, 23, 6, { f: 'paper' }),
    circle(60, 23, 6, { f: 'paper' }),
    path('M18 62L23 46H73L78 62Z', { f: 'soft' }),
    dot(32, 55, 2.5),
    dot(64, 55, 2.5),
  ], ['kassette', 'tape', 'mixtape', 'retro', 'audio']),
  item('floppy-disk', 'Diskette', 'Floppy disk', 80, 80, BLUE, [
    path('M6 0H68L80 12V74Q80 80 74 80H6Q0 80 0 74V6Q0 0 6 0Z'),
    rect(18, 0, 42, 26, { f: 'soft' }),
    rect(44, 5, 9, 16, { rx: 1, f: 'line', s: 'none' }),
    rect(10, 38, 60, 36, { rx: 3, f: 'paper' }),
    faint('M18 50H62M18 61H62'),
  ], ['diskette', 'floppy', 'speichern', 'save', 'retro']),
  item('usb-stick', 'USB-Stick', 'USB stick', 88, 48, GREEN, [
    rect(64, 12, 24, 24, { rx: 2, f: 'paper' }),
    rect(71, 17, 5, 5, { f: 'line', s: 'none' }),
    rect(79, 17, 5, 5, { f: 'line', s: 'none' }),
    rect(0, 4, 68, 40, { rx: 10 }),
    circle(12, 24, 5, { f: 'paper' }),
    rect(26, 14, 30, 20, { rx: 3, f: 'paper', w: 1.2 }),
  ], ['usb', 'stick', 'speicher', 'daten', 'flash drive']),
  item('memory-card', 'Speicherkarte', 'Memory card', 60, 80, VIOLET, [
    path('M6 0H42L60 18V74Q60 80 54 80H6Q0 80 0 74V6Q0 0 6 0Z'),
    ...[0, 1, 2, 3].map((i) => rect(9 + i * 8, 5, 5, 14, { rx: 1, f: 'line', s: 'none' })),
    rect(8, 32, 44, 40, { rx: 3, f: 'paper' }),
    faint('M16 44H44M16 54H44'),
  ], ['speicherkarte', 'sd', 'karte', 'memory card', 'speicher']),
  item('microchip', 'Mikrochip', 'Microchip', 80, 80, DARK, [
    stroke([22, 34, 46, 58].map((p) => `M${p} 2V14M${p} 66V78M2 ${p}H14M66 ${p}H78`).join(''), 4),
    rect(12, 12, 56, 56, { rx: 5 }),
    mark('M26 26H54V54H26Z', 1.5),
    dot(20, 20, 3, 'ink'),
  ], ['chip', 'mikrochip', 'prozessor', 'cpu', 'halbleiter']),
  item('circuit-board', 'Platine', 'Circuit board', 100, 70, GREEN, [
    rect(0, 0, 100, 70, { rx: 4 }),
    mark('M16 16H32L42 26H50M16 54H32L42 44H50M76 30H90V16M76 38H86V54', 2),
    rect(18, 28, 16, 12, { rx: 3, f: 'paper', w: 1.2 }),
    rect(50, 16, 26, 38, { rx: 2, f: 'line', s: 'none' }),
    circle(12, 16, 4.5, { f: 'paper', w: 1.2 }),
    circle(12, 54, 4.5, { f: 'paper', w: 1.2 }),
    circle(90, 12, 4.5, { f: 'paper', w: 1.2 }),
    circle(86, 58, 4.5, { f: 'paper', w: 1.2 }),
  ], ['platine', 'leiterplatte', 'pcb', 'elektronik', 'board']),
  item('satellite', 'Satellit', 'Satellite', 100, 64, BLUE, [
    stroke('M28 32H72M50 46V56', 3),
    dot(50, 59, 3.5),
    rect(0, 18, 30, 28, { rx: 2 }),
    rect(70, 18, 30, 28, { rx: 2 }),
    mark('M10 18V46M20 18V46M0 32H30M80 18V46M90 18V46M70 32H100', 1.2),
    stroke('M50 18V10', 2.5),
    path('M38 3C42 12 58 12 62 3Z'),
    rect(38, 16, 24, 32, { rx: 4, f: 'paper' }),
  ], ['satellit', 'satellite', 'weltraum', 'orbit', 'gps']),
  item('satellite-dish', 'Satellitenschüssel', 'Satellite dish', 74, 80, LIGHT, [
    stroke('M34 56L30 74', 4),
    rect(14, 72, 34, 8, { rx: 3 }),
    path('M4 12C0 48 30 70 64 56Z'),
    path('M4 12A37 7 36.3 0 0 64 56A37 7 36.3 0 0 4 12Z', { f: 'soft' }),
    stroke('M32 36L50 14', 2.5),
    circle(52, 12, 5),
  ], ['satellitenschuessel', 'schuessel', 'antenne', 'sat', 'empfang', 'dish']),
]

// ---------- Desk and household ----------

/** A fan blade from the hub at 40, 36 towards angle a. */
const blade = (a: number) => {
  const p = (r: number, d: number) => at(40, 36, r, a + d).join(' ')
  return path(`M40 36C${p(14, -0.9)} ${p(30, -0.55)} ${p(29, -0.05)}C${p(28, 0.35)} ${p(14, 0.5)} 40 36Z`)
}

const home: ShapeDef[] = [
  item('keyboard', 'Tastatur', 'Keyboard', 120, 50, DARK, [
    rect(0, 0, 120, 50, { rx: 6 }),
    ...[8, 20].flatMap((y) => Array.from({ length: 8 }, (_, i) => rect(8 + i * 13.5, y, 10, 9, { rx: 2, f: 'paper', w: 1 }))),
    ...[8, 21.5, 89, 102.5].map((x) => rect(x, 32, 10, 9, { rx: 2, f: 'paper', w: 1 })),
    rect(35, 32, 50, 9, { rx: 2, f: 'paper', w: 1 }),
  ], ['tastatur', 'keyboard', 'tippen', 'computer', 'eingabe']),
  item('mouse', 'Maus', 'Mouse', 50, 80, LIGHT, [
    path('M25 0C40 0 50 12 50 30V56C50 70 40 80 25 80C10 80 0 70 0 56V30C0 12 10 0 25 0Z'),
    mark('M1 32H49M25 0V32', 1.5),
    rect(21, 9, 8, 15, { rx: 4, f: 'paper' }),
  ], ['maus', 'mouse', 'computermaus', 'klicken', 'zeiger']),
  item('microwave', 'Mikrowelle', 'Microwave', 100, 62, GREY, [
    rect(8, 56, 10, 6, { rx: 2, f: 'line', s: 'none' }),
    rect(82, 56, 10, 6, { rx: 2, f: 'line', s: 'none' }),
    rect(0, 0, 100, 58, { rx: 5 }),
    mark('M74 0V58', 1.5),
    rect(8, 8, 58, 42, { rx: 4, f: 'paper' }),
    ellipse(37, 40, 18, 4, { f: 'soft', s: 'none' }),
    rect(79, 8, 16, 9, { rx: 1.5, f: 'line', s: 'none' }),
    circle(87, 29, 5, { f: 'paper' }),
    circle(87, 45, 5, { f: 'paper' }),
  ], ['mikrowelle', 'microwave', 'kueche', 'aufwaermen', 'kitchen']),
  item('vacuum', 'Staubsauger', 'Vacuum cleaner', 110, 80, RED, [
    stroke('M56 54C74 54 68 12 80 8', 3.5),
    stroke('M80 8L96 66', 4),
    rect(72, 2, 14, 9, { rx: 3 }),
    rect(84, 64, 26, 10, { rx: 3 }),
    stroke('M18 34Q30 18 42 34', 3.5),
    circle(12, 72, 7, { f: 'line' }),
    circle(52, 72, 7, { f: 'line' }),
    path('M0 70C0 46 12 32 32 32C52 32 64 46 64 70Z'),
    mark('M4 56H60', 2),
    circle(32, 46, 5, { f: 'paper' }),
  ], ['staubsauger', 'vacuum', 'saugen', 'putzen', 'haushalt']),
  item('robot-vacuum', 'Saugroboter', 'Robot vacuum', 84, 84, VIOLET, [
    stroke('M20 22L4 15M20 22L11 5M20 22L2 30M64 22L80 15M64 22L73 5M64 22L82 30', 2),
    circle(42, 46, 38),
    mark('M13 32A32 32 0 0 1 71 32', 2),
    circle(42, 42, 10, { f: 'soft' }),
  ], ['saugroboter', 'staubsauger', 'robot vacuum', 'putzen', 'smart home']),
  item('iron', 'Bügeleisen', 'Iron', 90, 68, TEAL, [
    path('M34 38C36 18 44 10 60 10H82Q88 10 88 16V38H76V22H60C52 22 48 28 46 38Z'),
    path('M0 68C4 48 24 38 54 38H88V68Z'),
    mark('M2 60H88', 2),
    circle(66, 49, 6, { f: 'paper' }),
  ], ['buegeleisen', 'iron', 'buegeln', 'waesche', 'haushalt']),
  item('hair-dryer', 'Föhn', 'Hair dryer', 96, 84, PINK, [
    path('M28 30H48L42 80Q41 84 37 84H29Q25 84 25 80Z'),
    rect(30, 46, 8, 12, { rx: 3, f: 'paper' }),
    path('M84 10L96 7V35L84 32Z'),
    path('M22 4H78Q86 4 86 12V30Q86 38 78 38H22A17 17 0 0 1 22 4Z'),
    circle(22, 21, 10, { f: 'paper' }),
    faint('M15 21H29M22 14V28'),
  ], ['foehn', 'haartrockner', 'hair dryer', 'haare', 'bad']),
  item('fan', 'Ventilator', 'Fan', 80, 96, SKY, [
    rect(36, 66, 8, 22),
    rect(12, 84, 56, 12, { rx: 6 }),
    circle(40, 36, 35, { f: 'paper', w: 2.5 }),
    blade(-Math.PI / 2),
    blade(Math.PI / 6),
    blade((5 * Math.PI) / 6),
    circle(40, 36, 7),
    dot(40, 36, 2.5),
  ], ['ventilator', 'fan', 'luft', 'kuehlen', 'sommer']),
  item('portable-speaker', 'Tragbare Box', 'Portable speaker', 100, 62, CORAL, [
    path('M28 18V8Q28 2 34 2H66Q72 2 72 8V18H64V10H36V18Z'),
    rect(0, 16, 100, 46, { rx: 23 }),
    circle(29, 39, 14, { f: 'paper' }),
    circle(71, 39, 14, { f: 'paper' }),
    circle(29, 39, 6, { f: 'soft' }),
    circle(71, 39, 6, { f: 'soft' }),
    dot(50, 39, 3, 'ink'),
  ], ['lautsprecher', 'box', 'bluetooth box', 'musik', 'tragbar', 'speaker']),
  item('projector', 'Beamer', 'Projector', 120, 62, GREY, [
    path('M44 28L0 12V60L44 44Z', { f: 'soft' }),
    rect(34, 54, 10, 8, { rx: 2, f: 'line', s: 'none' }),
    rect(100, 54, 10, 8, { rx: 2, f: 'line', s: 'none' }),
    rect(64, 8, 16, 8, { rx: 2 }),
    rect(24, 14, 96, 44, { rx: 8 }),
    circle(50, 36, 16, { f: 'paper' }),
    circle(50, 36, 8, { f: 'soft' }),
    mark('M80 26H108M80 34H108M80 42H108', 2),
  ], ['beamer', 'projektor', 'projector', 'praesentation', 'kino']),
]

export const SHAPES: ShapeDef[] = [...personal, ...media, ...power, ...storage, ...home]
