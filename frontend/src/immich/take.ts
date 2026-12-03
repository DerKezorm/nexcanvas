/**
 * "Aus Immich" on a board: what was chosen is taken one after the other (the server fetches each from Immich and keeps
 * it as it keeps an upload, `POST /api/immich/assets/{id}/take` with the board), and each answer goes on the board the
 * way an upload does. One alone lies like a dropped photo (into the empty outline under the point, too); several lie
 * in a grid around the point, up to four in a row (`board/grid.ts`), the album's case for a mood board.
 */
import type { MediaInfo } from '../api/client'
import type { Point, Rect } from '../board/geometry'
import { gridCell } from '../board/grid'
import type { ImmichAsset } from '../vendor/neximmich'

/** Where one taken file goes: the empty outline, a cell of the grid, or around the point. */
export type Placing = { slot?: true; cell?: Rect; spot: Point }

export type Taken = { placed: number; failed: unknown }

/**
 * Takes `assets` in their order with `take`, and hands each answer to `place` with where it goes. `slot`: an empty
 * outline lies under the point (only one alone goes into it, and only a picture: `place` decides by the answer). A
 * refusal stops nothing; the last one comes back in `failed`. The grid counts only what came, so a refusal leaves no
 * hole between the photos.
 */
export async function takeAll(
  assets: ImmichAsset[],
  at: Point,
  take: (asset: ImmichAsset) => Promise<MediaInfo>,
  place: (stored: MediaInfo, where: Placing) => void,
  slot = false,
): Promise<Taken> {
  const several = assets.length > 1
  let placed = 0
  let failed: unknown = null
  for (const asset of assets) {
    try {
      const stored = await take(asset)
      if (several) place(stored, { cell: gridCell(placed, assets.length, at), spot: at })
      else place(stored, slot ? { slot: true, spot: at } : { spot: at })
      placed++
    } catch (error) {
      failed = error
    }
  }
  return { placed, failed }
}
