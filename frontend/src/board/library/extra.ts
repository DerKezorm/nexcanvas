/**
 * The drawings of the packages of 0.13, in a part of their own that a board loads when it opens (`loadExtraPackages`
 * in `registry.ts`). Shipped like the others: never carried by a board, the same for everybody.
 */
import * as peoplePack from './packs/people'
import * as facesPack from './packs/faces'
import * as animalsPack from './packs/animals'
import * as naturePack from './packs/nature'
import * as foodPack from './packs/food'
import * as travelPack from './packs/travel'
import * as placesPack from './packs/places'
import * as schoolPack from './packs/school'
import * as sportPack from './packs/sport'
import * as healthPack from './packs/health'
import * as officePack from './packs/office'
import * as techPack from './packs/tech'
import * as toolsPack from './packs/tools'
import * as artsPack from './packs/arts'
import * as partyPack from './packs/party'
import * as uiPack from './packs/ui'
import * as infographicPack from './packs/infographic'
import type { ShapePackage } from './types'

const META = { version: '1.0.0', author: 'nexcanvas', license: 'AGPL-3.0', builtin: true, scope: 'builtin' as const, enabled: true }

export const EXTRA: ShapePackage[] = [
  { ...META, ...peoplePack.PACK, shapes: peoplePack.SHAPES },
  { ...META, ...facesPack.PACK, shapes: facesPack.SHAPES },
  { ...META, ...animalsPack.PACK, shapes: animalsPack.SHAPES },
  { ...META, ...naturePack.PACK, shapes: naturePack.SHAPES },
  { ...META, ...foodPack.PACK, shapes: foodPack.SHAPES },
  { ...META, ...travelPack.PACK, shapes: travelPack.SHAPES },
  { ...META, ...placesPack.PACK, shapes: placesPack.SHAPES },
  { ...META, ...schoolPack.PACK, shapes: schoolPack.SHAPES },
  { ...META, ...sportPack.PACK, shapes: sportPack.SHAPES },
  { ...META, ...healthPack.PACK, shapes: healthPack.SHAPES },
  { ...META, ...officePack.PACK, shapes: officePack.SHAPES },
  { ...META, ...techPack.PACK, shapes: techPack.SHAPES },
  { ...META, ...toolsPack.PACK, shapes: toolsPack.SHAPES },
  { ...META, ...artsPack.PACK, shapes: artsPack.SHAPES },
  { ...META, ...partyPack.PACK, shapes: partyPack.SHAPES },
  { ...META, ...uiPack.PACK, shapes: uiPack.SHAPES },
  { ...META, ...infographicPack.PACK, shapes: infographicPack.SHAPES },
]
