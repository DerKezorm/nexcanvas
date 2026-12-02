/**
 * The looks of a shape (`looks.ts`). The server works them out the same way (`backend/app/services/looks.py`): both are
 * held to the cases in `backend/tests/looks_cases.json`, which `UPDATE_LOOKS=1 npx vitest run looks` writes anew.
 */
import { BUILTIN } from './builtin'
import { EXTRA } from './extra'
import { flatten, lineShape, lookOf, nativeDef, seedOf, sequence, sketchShape, styled } from './looks'
import type { ShapeDef, ShapeElement } from './types'

const fs = 'node:fs'
const files = (await import(/* @vite-ignore */ fs)) as { readFileSync: (file: string, encoding: string) => string; writeFileSync: (file: string, text: string) => void }
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}

const shape = (key: string): ShapeDef => {
  const [pkg, id] = key.split('/')
  const def = [...BUILTIN, ...EXTRA].find((p) => p.id === pkg)?.shapes.find((s) => s.id === id)
  if (!def) throw new Error(key)
  return def
}
const PAINTS = new Set(['fill', 'line', 'ink', 'soft', 'paper', 'none', undefined])
/** Hatching: short ink strokes without a fill. */
const hatching = (els: ShapeElement[]) => els.filter((el) => el.t === 'path' && el.f === 'none' && el.s === 'ink' && /^M[^Q]*L/.test(el.d))

describe('the sketch', () => {
  it('is the same every time a shape is drawn, and another for another shape', () => {
    const cat = shape('animals/cat')
    expect(sketchShape(cat, 'animals/cat')).toEqual(sketchShape(cat, 'animals/cat'))
    expect(sketchShape(cat, 'animals/cat').elements).not.toEqual(sketchShape(cat, 'animals/dog').elements)
    // The random sequence itself starts where it is told.
    const a = sequence(seedOf('x'))
    const b = sequence(seedOf('x'))
    expect([a(0, 1), a(0, 1), a(0, 1)]).toEqual([b(0, 1), b(0, 1), b(0, 1)])
  })

  it('keeps to colour roles and the format: the fill fills, small white details become ink', () => {
    for (const key of ['network/router', 'animals/cat', 'travel/bus', 'school/worksheet']) {
      const out = sketchShape(shape(key), key)
      for (const el of out.elements) {
        expect(PAINTS.has(el.t === 'line' ? undefined : el.f), key).toBe(true)
        expect(PAINTS.has(el.s), key).toBe(true)
        if (el.t === 'path') expect(el.d).toMatch(/^[MLQZ0-9 .-]+$/)
      }
      expect(out.elements.some((el) => el.t !== 'line' && el.f === 'fill')).toBe(true)
    }
    // A large white area (a screen) stays paper; a small white detail (a lamp) turns to ink.
    const tv: ShapeDef = {
      id: 'tv',
      name: { en: 'tv' },
      vw: 100,
      vh: 80,
      elements: [
        { t: 'rect', x: 0, y: 0, width: 100, height: 80, f: 'fill', s: 'line' },
        { t: 'rect', x: 10, y: 10, width: 80, height: 50, f: 'paper', s: 'none' },
        { t: 'circle', cx: 50, cy: 70, r: 4, f: 'paper', s: 'none' },
      ],
    }
    // (Specks are ink dots of their own, circles; the parts of the drawing come out as paths.)
    const fills = sketchShape(tv, 'p/tv').elements.flatMap((el) => (el.t === 'path' ? [el.f] : []))
    expect(fills.filter((f) => f === 'paper')).toHaveLength(1)
    expect(fills.filter((f) => f === 'ink')).toHaveLength(1)
  })

  it('hatches a shape, but not one of a diagram or a floor plan, which hold words', () => {
    expect(hatching(styled(shape('basic/cloud'), 'basic/cloud', 'sketch').elements).length).toBeGreaterThan(0)
    expect(hatching(styled(shape('flow/decision'), 'flow/decision', 'sketch').elements)).toEqual([])
    expect(hatching(styled(shape('room/bed'), 'room/bed', 'sketch').elements)).toEqual([])
  })
})

describe('the line look', () => {
  it('draws every part as a line and the fill as a shifted patch behind it', () => {
    const out = lineShape(shape('basic/cloud')).elements
    expect(out.map((el) => [el.t === 'line' ? undefined : el.f, el.s])).toEqual([
      ['paper', 'none'],
      ['fill', 'none'],
      ['none', 'line'],
    ])
    const patch = out[1] as Extract<ShapeElement, { t: 'path' }>
    expect(patch.tx).toBeGreaterThan(0)
    expect(patch.ty).toBe(patch.tx)
  })

  it('keeps a patch inside its part where it would cover a line drawn before', () => {
    // The worksheet's coloured head lies on the page: shifted, it would hide the page's right edge.
    const out = lineShape(shape('school/worksheet')).elements
    const patches = out.filter((el): el is Extract<ShapeElement, { t: 'path' }> => el.t === 'path' && el.f === 'fill')
    expect(patches.length).toBe(1)
    expect(patches[0].sx).toBeLessThan(1)
  })

  it('leaves an unseen area unseen', () => {
    const hit: ShapeDef = { id: 'x', name: { en: 'x' }, vw: 100, vh: 100, elements: [{ t: 'rect', x: 0, y: 0, width: 100, height: 100, f: 'none', s: 'none' }] }
    expect(lineShape(hit).elements).toEqual(hit.elements)
  })
})

describe('looks on the board', () => {
  it('take only the known looks; anything else is smooth', () => {
    expect(lookOf('sketch')).toBe('sketch')
    expect(lookOf('line')).toBe('line')
    for (const odd of [undefined, null, '', 'Sketch', 3, {}]) expect(lookOf(odd)).toBe('smooth')
  })

  it('are worked out once per drawing, and smooth is the drawing itself', () => {
    const cloud = shape('basic/cloud')
    expect(styled(cloud, 'basic/cloud', 'smooth')).toBe(cloud)
    expect(styled(cloud, 'basic/cloud', 'sketch')).toBe(styled(cloud, 'basic/cloud', 'sketch'))
    expect(nativeDef('round', 160, 120)).toBe(nativeDef('round', 160.2, 119.8))
  })

  it('read paths as the browser does, also with arc flags written together', () => {
    const [a] = flatten('M0 0A10 10 0 0110 10')
    const [b] = flatten('M0 0A10 10 0 0 1 10 10')
    expect(a.pts).toEqual(b.pts)
    expect(a.pts.length).toBeGreaterThan(3)
  })

  it('move a path that was moved into place with it', () => {
    const def: ShapeDef = { id: 'x', name: { en: 'x' }, vw: 200, vh: 100, elements: [{ t: 'path', d: 'M0 0H50V50H0Z', tx: 100, ty: 20, f: 'fill', s: 'line' }] }
    const [first] = sketchShape(def, 'p/x').elements as Extract<ShapeElement, { t: 'path' }>[]
    const xs = [...first.d.matchAll(/[MLQ]\s*(-?[\d.]+)/g)].map((m) => Number(m[1]))
    expect(Math.min(...xs)).toBeGreaterThan(95)
  })
})

/** A shape saved from the board since 0.13.0: a turned part (a matrix), parts in their own colours, the main fill. */
const SAVED: ShapeDef = {
  id: 'garden-plan',
  name: { en: 'Garden plan' },
  vw: 200,
  vh: 120,
  fill: '#4ade80',
  elements: [
    { t: 'path', d: 'M0 0H80V40H0Z', f: 'fill', s: 'none', tx: 0, ty: 0 },
    // Turned by 90 degrees: from x 120 to 160 and y 0 to 100.
    { t: 'path', d: 'M0 0H100V40H0Z', f: '#2563eb', s: 'none', m: [0, 1, -1, 0, 160, 0] },
    { t: 'path', d: 'M0 110H200', f: 'none', s: '#dc2626', w: 3 },
  ],
}

describe('a shape saved from the board in a look', () => {
  it('turns its turned part in the sketch as well', () => {
    const turned = sketchShape(SAVED, 'own/garden-plan').elements.filter((el) => el.t === 'path' && el.f === '#2563eb') as Extract<ShapeElement, { t: 'path' }>[]
    expect(turned.length).toBeGreaterThan(0)
    const xs = turned.flatMap((el) => [...el.d.matchAll(/[MLQ]\s*(-?[\d.]+)/g)].map((m) => Number(m[1])))
    // Upright it would reach x 100; turned it lies between 120 and 160 (a little wobble aside).
    expect(Math.min(...xs)).toBeGreaterThan(110)
    expect(Math.max(...xs)).toBeLessThan(170)
  })

  it('keeps a part in its own colour as drawn in the line look, with no patch of the fill colour', () => {
    const out = lineShape(SAVED).elements
    expect(out).toContainEqual(SAVED.elements[1])
    // Only the part in the main fill gets a shifted patch.
    expect(out.filter((el) => el.t === 'path' && el.f === 'fill' && el.s === 'none')).toHaveLength(1)
    expect(out.some((el) => el.s === '#dc2626')).toBe(true)
  })
})

/** The cases the server is held to as well. */
const CASES = ['basic/cloud', 'network/router', 'flow/decision', 'room/bed', 'animals/cat', 'school/worksheet', 'food/hot-dog', 'signs/arrow-ring', 'faces/happy', 'travel/bus', 'uml/class', 'house/socket-double']
const FILE = '../backend/tests/looks_cases.json'

it('works the looks out as the server does (the shared cases)', () => {
  const now: Record<string, { shape: ShapeDef; sketch: ShapeElement[]; line: ShapeElement[] }> = {}
  for (const key of CASES) {
    const def = shape(key)
    now[key] = { shape: { ...def, name: { en: def.name.en } }, sketch: styled(def, key, 'sketch').elements, line: styled(def, key, 'line').elements }
  }
  now['own/garden-plan'] = { shape: SAVED, sketch: styled(SAVED, 'own/garden-plan', 'sketch').elements, line: styled(SAVED, 'own/garden-plan', 'line').elements }
  const native = nativeDef('round', 160, 120)
  now['native/round'] = { shape: native, sketch: styled(native, 'native/round', 'sketch').elements, line: styled(native, 'native/round', 'line').elements }
  const text = JSON.stringify(now, null, 1) + '\n'
  if (env.UPDATE_LOOKS) files.writeFileSync(FILE, text)
  expect(JSON.parse(files.readFileSync(FILE, 'utf-8'))).toEqual(JSON.parse(text))
})
