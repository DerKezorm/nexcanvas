/**
 * More network: cloud storage, servers and sync, cluster, backup and snapshot, camera kinds (dome, bullet, PTZ,
 * doorbell), IoT gateway, fibre cable, mesh Wi-Fi, PoE switch, radio link, blade server, DNS, monitoring, logs,
 * secret vault, identity provider, API gateway, message bus and edge device.
 */
import { BLUE, LIGHT, circle, ellipse, line, mark, path, polygonPoints, rect, stroke, through } from '../draw'
import type { ShapeDef, ShapeElement } from '../types'

export const PACK = { id: 'network', more: true }

type Pt = [number, number]

/** Words beside the symbol, as for the other network shapes. */
const BESIDE = { x: 1.04, y: 0.15, w: 1.15, h: 0.7 }

/** A device of fixed proportions, its name beside it. */
const item = (id: string, de: string, en: string, vw: number, vh: number, elements: ShapeElement[], words: string[], fill = BLUE): ShapeDef => ({
  id,
  name: { de, en },
  words,
  vw,
  vh,
  keep: true,
  elements,
  text: BESIDE,
  fill,
})

const dot = (cx: number, cy: number, r: number, f: 'line' | 'ink' | 'paper' = 'line') => circle(cx, cy, r, { f, s: 'none' })

/** A small arrow head at `tip`, pointing along dx, dy. */
const head = (tip: Pt, dx: number, dy: number, size = 5): ShapeElement => {
  const len = Math.hypot(dx, dy)
  const [ux, uy] = [dx / len, dy / len]
  const [bx, by] = [tip[0] - ux * size * 1.3, tip[1] - uy * size * 1.3]
  return path(through([tip, [bx - uy * size, by + ux * size], [bx + uy * size, by - ux * size]]), { f: 'line', s: 'line', w: 1 })
}

/** The cloud all cloud services sit in: 100 by 64, flat below. */
const CLOUD = 'M22 62C9 62 2 54 2 45C2 36 9 29 18 29C18 15 29 6 42 6C51 6 58 11 62 18C66 15 71 14 75 14C86 14 94 22 94 32C98 35 100 40 100 46C100 55 93 62 84 62Z'

/** A cylinder (disk, database) from x, y of width w and height h. */
const cylinder = (x: number, y: number, w: number, h: number, ry: number, f: 'fill' | 'paper' = 'fill', band = true): ShapeElement[] => {
  const rx = w / 2
  return [
    path(`M${x} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 0 ${x + w} ${y + h - ry}V${y + ry}Z`, { f }),
    ellipse(x + rx, y + ry, rx, ry, { f }),
    ...(band ? [stroke(`M${x} ${y + h / 2}A${rx} ${ry} 0 0 0 ${x + w} ${y + h / 2}`, 1.2)] : []),
  ]
}

/** A cube seen from a corner, as a container is drawn. */
const cube = (cx: number, cy: number, r: number): ShapeElement[] => {
  const p = polygonPoints(6, cx, cy, r)
  return [path(through(p), { f: 'paper', w: 1.2 }), stroke(`M${cx} ${cy}L${p[3][0]} ${p[3][1]}M${cx} ${cy}L${p[1][0]} ${p[1][1]}M${cx} ${cy}L${p[5][0]} ${p[5][1]}`, 1.2)]
}

const cloud: ShapeDef[] = [
  item('cloud-storage', 'Cloud-Speicher', 'Cloud storage', 100, 64, [path(CLOUD), ...cylinder(39, 22, 26, 32, 5, 'paper')], ['cloud', 'speicher', 'storage', 'online', 'bucket'], LIGHT),
  item(
    'cloud-server', 'Cloud-Server', 'Cloud server', 100, 64,
    [path(CLOUD), ...[24, 40].flatMap((y) => [rect(35, y, 34, 13, { rx: 2, f: 'paper', w: 1.2 }), stroke(`M41 ${y + 6.5}H52`, 2), dot(62, y + 6.5, 2.2)])],
    ['cloud', 'server', 'vps', 'hosting', 'rechenzentrum'], LIGHT,
  ),
  item(
    'cloud-sync', 'Cloud-Sync', 'Cloud sync', 100, 64,
    [path(CLOUD), stroke('M39 38A13 13 0 0 1 63.3 31.5', 3), head([65.8, 35.8], 0.5, 0.87), stroke('M65 38A13 13 0 0 1 40.7 44.5', 3), head([38.2, 40.2], -0.5, -0.87)],
    ['cloud', 'sync', 'abgleich', 'synchronisieren', 'online'], LIGHT,
  ),
]

const ops: ShapeDef[] = [
  item('cluster', 'Cluster', 'Cluster', 64, 72, [path(through(polygonPoints(6, 32, 36, 36))), ...cube(32, 21, 11), ...cube(20, 44, 11), ...cube(44, 44, 11)], ['cluster', 'knoten', 'pods', 'orchestrierung', 'kubernetes']),
  item(
    'backup', 'Sicherung', 'Backup', 70, 70,
    [...cylinder(2, 2, 42, 56, 7), circle(50, 50, 19, { f: 'paper' }), stroke('M38.7 54.1A12 12 0 1 0 38.7 45.9', 2.5), head([37.2, 50.4], -0.34, 0.94, 3.5), stroke('M50 42V50L55.5 53.5', 2)],
    ['backup', 'sicherung', 'wiederherstellen', 'restore', 'datensicherung'],
  ),
  item('snapshot', 'Snapshot', 'Snapshot', 72, 66, [stroke('M2 18V2H18M54 2H70V18M70 48V64H54M18 64H2V48', 3), ...cylinder(20, 13, 32, 40, 6)], ['snapshot', 'momentaufnahme', 'abbild', 'stand', 'zustand']),
]

const cameras: ShapeDef[] = [
  item('dome-camera', 'Dome-Kamera', 'Dome camera', 64, 38, [path('M8 9A24 27 0 0 0 56 9Z'), rect(0, 0, 64, 10, { rx: 3 }), circle(32, 23, 8, { f: 'paper' }), dot(32, 23, 3.5)], ['kamera', 'dome', 'kuppel', 'ueberwachung', 'cctv']),
  item(
    'bullet-camera', 'Bullet-Kamera', 'Bullet camera', 90, 56,
    [rect(0, 30, 8, 26, { rx: 2 }), stroke('M8 44H32V34', 4), rect(18, 12, 60, 22, { rx: 6 }), rect(76, 15, 7, 16, { rx: 2, f: 'line', s: 'none' }), rect(12, 4, 78, 8, { rx: 2 })],
    ['kamera', 'bullet', 'aussen', 'ueberwachung', 'cctv'],
  ),
  item(
    'ptz-camera', 'PTZ-Kamera', 'PTZ camera', 70, 72,
    [rect(20, 0, 30, 6, { rx: 2 }), rect(31, 6, 8, 9), rect(14, 14, 42, 34, { rx: 14 }), circle(35, 31, 10, { f: 'paper' }), dot(35, 31, 4.5), stroke('M6.8 54.6A30 10 0 1 0 63.2 54.6', 2.5), head([9.8, 51.9], 0.74, -0.67, 4), head([60.2, 51.9], -0.74, -0.67, 4)],
    ['kamera', 'ptz', 'schwenken', 'neigen', 'zoom', 'ueberwachung'],
  ),
  item('doorbell-camera', 'Video-Türklingel', 'Video doorbell', 36, 64, [rect(0, 0, 36, 64, { rx: 10 }), circle(18, 17, 9, { f: 'paper' }), dot(18, 17, 4.5), circle(18, 46, 9, { f: 'paper' }), circle(18, 46, 4.5, { f: 'soft', s: 'none' })], ['klingel', 'tuerklingel', 'videoklingel', 'doorbell', 'kamera']),
]

const things: ShapeDef[] = [
  item(
    'iot-gateway', 'IoT-Gateway', 'IoT gateway', 80, 66,
    [stroke('M14 20L8 2M66 20L72 2', 3), rect(0, 20, 80, 46, { rx: 8 }), mark('M40 43L24 33M40 43L56 33M40 43L24 53M40 43L56 53', 2), dot(40, 43, 5, 'ink'), ...[[24, 33], [56, 33], [24, 53], [56, 53]].map(([x, y]) => dot(x, y, 3.5, 'ink'))],
    ['gateway', 'hub', 'iot', 'zigbee', 'bridge', 'funk'],
  ),
  item(
    'fiber-cable', 'Glasfaserkabel', 'Fibre cable', 84, 60,
    [stroke('M4 58C4 36 18 30 34 30', 5), path('M32 25H44V35H32Z'), rect(42, 21, 22, 18, { rx: 3 }), rect(64, 26, 6, 8, { f: 'paper' }), stroke('M74 30H84M73 23L80 16M73 37L80 44', 2)],
    ['glasfaser', 'fiber', 'lwl', 'kabel', 'licht'],
  ),
  item('mesh-node', 'Mesh-Knoten', 'Mesh node', 50, 72, [rect(5, 26, 40, 46, { rx: 14 }), dot(25, 62, 3, 'paper'), stroke('M14 18A16 16 0 0 1 36 18M5 10A28 28 0 0 1 45 10', 3)], ['mesh', 'wlan', 'wifi', 'repeater', 'knoten']),
]

const links: ShapeDef[] = [
  item(
    'mesh-network', 'Mesh-Netz', 'Mesh network', 82, 68,
    [
      stroke('M10 10L62 10L72 48L30 58L10 10M10 10L38 32M62 10L38 32M72 48L38 32M30 58L38 32M62 10L30 58', 2),
      ...[[10, 10], [62, 10], [72, 48], [30, 58], [38, 32]].map(([x, y]) => circle(x, y, 8)),
    ],
    ['mesh', 'vermascht', 'netz', 'knoten', 'topologie'],
  ),
  item(
    'poe-switch', 'PoE-Switch', 'PoE switch', 110, 44,
    [rect(0, 0, 110, 44, { rx: 6 }), ...[0, 1, 2, 3, 4, 5].map((i) => rect(10 + i * 12, 16, 9, 12, { rx: 1, f: 'paper', w: 1 })), path('M96 6L84 24H92L88 38L101 18H93Z', { f: 'paper', w: 1.2 })],
    ['poe', 'switch', 'strom', 'power over ethernet', 'ports'],
  ),
  item(
    'radio-link', 'Richtfunk', 'Radio link', 110, 64,
    [
      stroke('M8 4V62M102 4V62M0 62H16M94 62H110', 3),
      rect(10, 8, 18, 32, { rx: 3 }), path('M28 8C38 13 38 35 28 40Z'),
      rect(82, 8, 18, 32, { rx: 3 }), path('M82 8C72 13 72 35 82 40Z'),
      stroke('M42 24H68', 3, true),
    ],
    ['richtfunk', 'funkstrecke', 'antenne', 'point to point', 'wlan bridge'],
  ),
  item(
    'blade-server', 'Blade-Server', 'Blade server', 96, 72,
    [rect(0, 0, 96, 72, { rx: 4 }), ...Array.from({ length: 7 }, (_, i) => 9 + i * 11.5).flatMap((x) => [rect(x, 8, 9, 56, { rx: 1.5, f: 'paper', w: 1.2 }), dot(x + 4.5, 16, 2), stroke(`M${x + 4.5} 44V56`, 2)])],
    ['blade', 'server', 'chassis', 'rechenzentrum', 'einschub'],
  ),
  item(
    'dns-server', 'DNS-Server', 'DNS server', 76, 72,
    [
      rect(0, 0, 56, 62, { rx: 5 }), line(0, 21, 56, 21, 1.2), line(0, 41, 56, 41, 1.2), ...[10.5, 31].flatMap((y) => [stroke(`M9 ${y}H27`, 2), dot(44, y, 3, 'paper')]),
      circle(54, 50, 21), mark('M33 50H75M54 29C44 39 44 61 54 71M54 29C64 39 64 61 54 71M37 39H71M37 61H71', 1.4),
    ],
    ['dns', 'nameserver', 'domain', 'aufloesung', 'adressen'],
  ),
]

const watch: ShapeDef[] = [
  item(
    'monitoring', 'Monitoring', 'Monitoring', 90, 70,
    [rect(0, 0, 90, 56, { rx: 4 }), rect(5, 5, 80, 46, { rx: 2, f: 'paper', w: 1 }), stroke('M11 30H27L33 15L41 44L48 23L53 30H79', 2.5), path('M36 56H54L57 65H33Z'), line(24, 68, 66, 68, 3)],
    ['monitoring', 'ueberwachung', 'dashboard', 'puls', 'status', 'grafana'],
  ),
  item(
    'log-storage', 'Log-Speicher', 'Log storage', 72, 72,
    [...cylinder(2, 2, 44, 58, 7), path('M30 22H60L70 32V70H30Z', { f: 'paper' }), stroke('M60 22V32H70', 1.2), stroke('M37 42H62M37 51H57M37 60H63', 2.2)],
    ['log', 'protokoll', 'logs', 'syslog', 'ereignisse'],
  ),
  item(
    'secret-vault', 'Secret-Tresor', 'Secret vault', 72, 72,
    [
      rect(8, 64, 10, 8, { f: 'line', s: 'none' }), rect(54, 64, 10, 8, { f: 'line', s: 'none' }),
      rect(0, 0, 72, 66, { rx: 5 }), rect(7, 7, 58, 52, { rx: 3, w: 1.5 }),
      circle(30, 33, 14, { f: 'paper' }), stroke('M30 19V24M30 42V47M16 33H21M39 33H44', 2), dot(30, 33, 4.5),
      rect(51, 22, 6, 22, { rx: 3, f: 'line', s: 'none' }),
    ],
    ['tresor', 'secret', 'geheimnis', 'vault', 'passwort', 'schluessel'],
  ),
  item(
    'identity-provider', 'Identitäts-Anbieter', 'Identity provider', 86, 64,
    [
      rect(0, 0, 70, 48, { rx: 5 }), circle(18, 17, 7, { f: 'paper' }), path('M7 38C7 28 29 28 29 38Z', { f: 'paper' }), mark('M38 15H60M38 25H56M38 35H48', 2.2),
      path('M64 46H86V54H82V60H76V54H64Z'), circle(54, 50, 13), circle(50, 50, 4, { f: 'paper' }),
    ],
    ['identitaet', 'idp', 'sso', 'oidc', 'anmeldung', 'ausweis'],
  ),
  item(
    'api-gateway', 'API-Gateway', 'API gateway', 96, 72,
    [
      rect(32, 4, 32, 64, { rx: 4 }), path('M40 68V34A8 8 0 0 1 56 34V68Z', { f: 'paper' }),
      stroke('M2 40H23', 2.5), head([30, 40], 1, 0, 4),
      stroke('M70 40L84 23M70 40H86M70 40L84 57', 2.5), head([89.5, 16], 0.63, -0.77, 4), head([93, 40], 1, 0, 4), head([89.5, 64], 0.63, 0.77, 4),
    ],
    ['api', 'gateway', 'schnittstelle', 'eingang', 'routing'],
  ),
  item(
    'message-bus', 'Message-Bus', 'Message bus', 110, 64,
    [
      stroke('M20 14V26M55 14V26M90 14V26M37 38V50M72 38V50', 2),
      rect(0, 26, 110, 12, { rx: 6 }), mark('M12 32H98', 1.5, true),
      ...[10, 45, 80].map((x) => rect(x, 0, 20, 14, { rx: 3, f: 'paper' })), ...[27, 62].map((x) => rect(x, 50, 20, 14, { rx: 3, f: 'paper' })),
    ],
    ['bus', 'message bus', 'nachrichten', 'events', 'mqtt', 'broker'],
  ),
  item(
    'edge-device', 'Edge-Gerät', 'Edge device', 80, 60,
    [...Array.from({ length: 8 }, (_, i) => rect(6 + i * 9.5, 2, 5, 14, { rx: 1 })), rect(0, 14, 80, 46, { rx: 5 }), rect(10, 34, 12, 10, { rx: 1, f: 'paper', w: 1.2 }), rect(27, 34, 12, 10, { rx: 1, f: 'paper', w: 1.2 }), dot(58, 39, 3, 'paper'), dot(68, 39, 3, 'paper')],
    ['edge', 'edge computing', 'industrie-pc', 'lokal', 'mini-pc'],
  ),
]

export const SHAPES: ShapeDef[] = [...cloud, ...ops, ...cameras, ...things, ...links, ...watch]
