import { Eye, EyeOff, Shapes } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api, authApi, type Me } from '../api/client'
import { BUILTIN } from '../board/library/builtin'
import { EXTRA_PACKAGES } from '../board/library/extraIds'
import { ICON_PACKAGES, loadIconPackages } from '../board/library/icons'
import { ShapeTile } from '../board/library/LibShape'
import { useExtraPackages } from '../board/library/registry'
import { named, type ShapePackage } from '../board/library/types'
import { useBoards } from '../board/store'
import { Outcome } from '../pages/settings/Outcome'
import { useAuth } from '../state/auth'
import { Box, Button, Card, CheckboxRow } from '../vendor/nexui'

/** Four shapes spread over the package, as its picture. */
function sample(pkg: ShapePackage) {
  const n = pkg.shapes.length
  if (n <= 4) return pkg.shapes
  return [0, 1, 2, 3].map((i) => pkg.shapes[Math.floor((i * n) / 4)])
}

/**
 * Which packages the own library on the board shows: each one on or off, for this account only. What is already on a
 * board stays drawn; a package switched off only leaves the library.
 */
export function LibraryChoice({ me }: { me: Me }) {
  const { t, i18n } = useTranslation()
  const { setMe } = useAuth()
  const boards = useBoards()
  const [icons, setIcons] = useState<ShapePackage[]>([])
  const [installed, setInstalled] = useState<ShapePackage[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const hidden = useMemo(() => new Set(me.preferences?.library_hidden ?? []), [me])
  const extra = useExtraPackages()
  const spaceIds = useMemo(() => boards.spaces.map((s) => s.id).join(','), [boards.spaces])

  useEffect(() => {
    let alive = true
    loadIconPackages().then((list) => alive && setIcons(list), () => undefined)
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    let alive = true
    const asks = [undefined, ...spaceIds.split(',').filter(Boolean).map(Number)].map((space) => api<ShapePackage[]>('/api/shape-packages', { query: space ? { space } : {} }).catch(() => []))
    Promise.all(asks).then((lists) => {
      if (!alive) return
      const seen = new Map<string, ShapePackage>()
      for (const pkg of lists.flat()) if (pkg.enabled !== false) seen.set(pkg.id, pkg)
      setInstalled([...seen.values()])
    })
    return () => {
      alive = false
    }
  }, [spaceIds])

  const save = (next: Set<string>) => {
    setProblem(null)
    const before = me
    const library_hidden = [...next]
    setMe({ ...me, preferences: { ...me.preferences, library_hidden } } as Me)
    authApi.preferences({ library_hidden }).then(
      (preferences) => setMe({ ...me, preferences } as Me),
      () => {
        setMe(before)
        setProblem('internal_error')
      },
    )
  }
  const switchOne = (id: string, on: boolean) => {
    const next = new Set(hidden)
    if (on) next.delete(id)
    else next.add(id)
    save(next)
  }
  const switchAll = (ids: string[], on: boolean) => {
    const next = new Set(hidden)
    for (const id of ids) {
      if (on) next.delete(id)
      else next.add(id)
    }
    save(next)
  }

  // The packages of 0.13 by name at once, their pictures once loaded.
  const shipped: ShapePackage[] = [...BUILTIN, ...EXTRA_PACKAGES.map((known) => extra.find((p) => p.id === known.id) ?? { id: known.id, name: known.name, version: '', author: '', license: '', shapes: [] })]
  const iconPackages: ShapePackage[] = ICON_PACKAGES.map((known) => icons.find((p) => p.id === known.id) ?? { id: known.id, name: known.name, version: '', author: '', license: '', shapes: [] })

  const group = (title: string, text: string, packages: ShapePackage[]) => (
    <Box
      title={title}
      hint={text}
      actions={
        <>
          <Button size="sm" kind="secondary" icon={Eye} onClick={() => switchAll(packages.map((p) => p.id), true)}>
            {t('libraryChoice.allOn')}
          </Button>
          <Button size="sm" kind="secondary" icon={EyeOff} onClick={() => switchAll(packages.map((p) => p.id), false)}>
            {t('libraryChoice.allOff')}
          </Button>
        </>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {packages.map((pkg) => {
          const name = named(pkg.name, i18n.language)
          const on = !hidden.has(pkg.id)
          return (
            // The kit's row to tick, its picture of four shapes in the line under the name; a package switched off fades.
            <div key={pkg.id} data-package-choice={pkg.id} className={'min-w-0 transition-opacity ' + (on ? '' : 'opacity-70')}>
              <CheckboxRow
                label={name}
                hint={
                  <span className="mt-1 flex items-center gap-2">
                    <span className="flex shrink-0 gap-0.5" aria-hidden>
                      {sample(pkg).map((def) => (
                        <ShapeTile key={def.id} def={def} size={22} />
                      ))}
                    </span>
                    {pkg.shapes.length ? t('libraryChoice.count', { count: pkg.shapes.length }) : '…'}
                  </span>
                }
                checked={on}
                onChange={(value) => switchOne(pkg.id, value)}
              />
            </div>
          )
        })}
      </div>
    </Box>
  )

  return (
    <Card id="library-choice" icon={Shapes} title={t('libraryChoice.title')} subtitle={t('libraryChoice.text')}>
      <Outcome problem={problem} />
      {group(t('libraryChoice.shipped'), t('libraryChoice.shippedText'), shipped)}
      {group(t('libraryChoice.icons'), t('libraryChoice.iconsText'), iconPackages)}
      {installed.length > 0 && group(t('libraryChoice.installed'), t('libraryChoice.installedText'), installed)}
    </Card>
  )
}
