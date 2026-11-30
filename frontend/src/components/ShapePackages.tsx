import { ChevronDown, ChevronRight, FileUp, Shapes, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api, ApiError } from '../api/client'
import { svgToShape } from '../board/library/convert'
import { ShapeTile } from '../board/library/LibShape'
import { named, type ShapeDef, type ShapePackage } from '../board/library/types'
import { errorText } from '../lib/errors'
import { Button, Checkbox, ConfirmDialog, Field, Notice, Rows } from '../vendor/nexui'
import { Quiet } from './KitExtras'

type Installed = ShapePackage & { key: number }

/** The page's own refusals of a file, before anything reaches the server; named whole, so the text guard sees them. */
const LOCAL: Record<string, string> = { not_svg: 'packages_not_svg', empty_svg: 'packages_empty_svg', not_json: 'packages_not_json' }

/** What went wrong, as an error code with its values (the server says which shape and field a package fails on). */
function trouble(error: unknown): { code: string; values: Record<string, unknown> } {
  if (error instanceof ApiError) return { code: error.code, values: error.values }
  const local = error instanceof Error ? error.message : ''
  return { code: Object.hasOwn(LOCAL, local) ? LOCAL[local] : 'internal_error', values: {} }
}

/** The parts of a package the server keeps (no key, scope or switch). */
function body(pkg: ShapePackage, shapes: ShapeDef[] = pkg.shapes) {
  return { name: pkg.name, version: pkg.version, author: pkg.author, license: pkg.license, shapes }
}

/**
 * The shape packages of a space, or of the whole server (`space` null): each with its shapes, switched on or off,
 * passed on as a file, shapes added from SVG files or taken out; new packages empty or from a file.
 */
export function PackageList({ space, canChange }: { space: number | null; canChange: boolean }) {
  const { t, i18n } = useTranslation()
  const [list, setList] = useState<Installed[] | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [problem, setProblem] = useState<{ code: string; values: Record<string, unknown> } | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [naming, setNaming] = useState('')
  const [removing, setRemoving] = useState<Installed | null>(null)
  const [removeProblem, setRemoveProblem] = useState<{ code: string; values: Record<string, unknown> } | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const svgInput = useRef<HTMLInputElement>(null)
  const svgFor = useRef<Installed | null>(null)

  const load = useCallback(() => {
    api<Installed[]>('/api/shape-packages', { query: space ? { space } : {} }).then(
      (all) => setList(all.filter((p) => (space ? p.scope === 'space' : p.scope === 'server'))),
      (error) => setProblem(trouble(error)),
    )
  }, [space])
  useEffect(load, [load])

  const run = async (work: () => Promise<unknown>, success?: string) => {
    setBusy(true)
    setProblem(null)
    setDone(null)
    try {
      await work()
      if (success) setDone(success)
      load()
    } catch (error) {
      setProblem(trouble(error))
    } finally {
      setBusy(false)
    }
  }

  const replace = (pkg: Installed, shapes: ShapeDef[]) => api(`/api/shape-packages/${pkg.key}`, { method: 'PUT', body: { package: body(pkg, shapes) } })

  const importFile = (file: File) =>
    void run(async () => {
      let parsed: unknown
      try {
        parsed = JSON.parse(await file.text())
      } catch {
        throw new Error('not_json')
      }
      await api('/api/shape-packages', { method: 'POST', body: { space, package: parsed } })
    }, t('packages.imported'))

  return (
    <div className="flex flex-col gap-3" data-testid="packages">
      {list?.length === 0 && <Quiet>{t('packages.none')}</Quiet>}
      {!!list?.length && (
        <div className="rounded-[12px] border border-solid border-[var(--nexui-line)] px-4">
          <Rows label={t('packages.title')}>
            {list.map((pkg) => {
              const isOpen = open === pkg.key
              const name = named(pkg.name, i18n.language)
              return (
                <li key={pkg.key} className="py-3 text-sm leading-5" data-package-key={pkg.key}>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : pkg.key)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left [font-family:inherit]"
                      aria-expanded={isOpen}
                    >
                      {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-[var(--nexui-text-muted)]" aria-hidden /> : <ChevronRight className="h-4 w-4 shrink-0 text-[var(--nexui-text-muted)]" aria-hidden />}
                      <span className="truncate font-medium text-[var(--nexui-text)]">{name}</span>
                      <span className="shrink-0 text-xs leading-4 text-[var(--nexui-text-muted)]">
                        {t('packages.shapes', { count: pkg.shapes.length })} · {pkg.version}
                        {pkg.author ? ` · ${pkg.author}` : ''}
                        {pkg.license ? ` · ${pkg.license}` : ''}
                      </span>
                    </button>
                    {canChange && (
                      <Checkbox
                        label={t('packages.on')}
                        checked={pkg.enabled !== false}
                        testId={`package-on-${pkg.key}`}
                        onChange={(on) => {
                          // The switch moves at once; a refusal puts it back with the list loaded again.
                          setList((all) => all?.map((p) => (p.key === pkg.key ? { ...p, enabled: on } : p)) ?? all)
                          void run(() => api(`/api/shape-packages/${pkg.key}`, { method: 'PUT', body: { enabled: on } }))
                        }}
                      />
                    )}
                    {canChange && (
                      <Button
                        size="sm"
                        kind="secondary"
                        icon="Plus"
                        busy={busy}
                        onClick={() => {
                          svgFor.current = pkg
                          svgInput.current?.click()
                        }}
                      >
                        {t('packages.addSvg')}
                      </Button>
                    )}
                    <Button size="sm" kind="secondary" icon="Download" href={`/api/shape-packages/${pkg.key}/file`}>
                      {t('packages.download')}
                    </Button>
                    {canChange && (
                      <Button size="sm" kind="danger" icon="Trash2" onClick={() => setRemoving(pkg)}>
                        {t('packages.remove')}
                      </Button>
                    )}
                  </div>
                  {isOpen && (
                    <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
                      {pkg.shapes.length === 0 && (
                        <div className="col-span-full">
                          <Quiet small>{t('packages.empty')}</Quiet>
                        </div>
                      )}
                      {pkg.shapes.map((shape) => (
                        <div key={shape.id} className="group relative rounded-[9px] border border-solid border-[var(--nexui-line)] bg-[var(--nexui-field)] p-2 text-center">
                          <div className="grid h-12 place-items-center">
                            <ShapeTile def={shape} size={40} />
                          </div>
                          <p className="m-0 mt-1 truncate text-[11px] text-[var(--nexui-text-muted)]" title={named(shape.name, i18n.language)}>
                            {named(shape.name, i18n.language)}
                          </p>
                          {canChange && (
                            // No button of the kit fits a tile this small; in its colours, as the kit's `Chip` removes.
                            <button
                              type="button"
                              onClick={() => void run(() => replace(pkg, pkg.shapes.filter((s) => s.id !== shape.id)))}
                              aria-label={t('packages.removeShape', { name: named(shape.name, i18n.language) })}
                              className="absolute top-1 right-1 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-[6px] border-0 bg-transparent p-0 text-[var(--nexui-text-muted)] opacity-0 group-hover:opacity-100 hover:bg-[color-mix(in_srgb,var(--nexui-danger)_14%,transparent)] hover:text-[var(--nexui-danger)] focus-visible:opacity-100"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              )
            })}
          </Rows>
        </div>
      )}
      {canChange && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <Field
              label={t('packages.newName')}
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              placeholder={t('packages.newPlaceholder')}
              action={
                <Button
                  kind="primary"
                  icon={Shapes}
                  busy={busy}
                  disabled={!naming.trim()}
                  onClick={() =>
                    void run(async () => {
                      await api('/api/shape-packages', { method: 'POST', body: { space, package: { name: { de: naming.trim(), en: naming.trim() }, version: '1.0.0', shapes: [] } } })
                      setNaming('')
                    }, t('packages.made'))
                  }
                >
                  {t('packages.new')}
                </Button>
              }
            />
          </div>
          <Button kind="secondary" icon={FileUp} busy={busy} accept="application/json,.json" onFile={importFile} testId="packages-import">
            {t('packages.import')}
          </Button>
        </div>
      )}
      {(problem || done) && (
        <div aria-live="polite">{problem ? <Notice tone="danger">{errorText(problem.code, problem.values)}</Notice> : <Notice tone="ok">{done}</Notice>}</div>
      )}
      <input
        ref={svgInput}
        type="file"
        accept="image/svg+xml,.svg"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          const pkg = svgFor.current
          if (!files.length || !pkg) return
          void run(async () => {
            const made: ShapeDef[] = []
            for (const file of files) made.push(svgToShape(await file.text(), file.name))
            await replace(pkg, [...pkg.shapes, ...made])
            setOpen(pkg.key)
          }, t('packages.svgAdded', { count: files.length }))
        }}
      />
      {removing && (
        <ConfirmDialog
          title={t('packages.removeTitle', { name: named(removing.name, i18n.language) })}
          text={t('packages.removeText')}
          confirm={{ label: t('packages.remove'), kind: 'danger', icon: 'Trash2' }}
          cancel={t('common.cancel')}
          closeLabel={t('common.close')}
          busy={removeBusy}
          error={removeProblem ? errorText(removeProblem.code, removeProblem.values) : undefined}
          onCancel={() => {
            setRemoving(null)
            setRemoveProblem(null)
          }}
          onConfirm={() => {
            setRemoveBusy(true)
            setRemoveProblem(null)
            api(`/api/shape-packages/${removing.key}`, { method: 'DELETE' })
              .then(() => {
                setRemoving(null)
                load()
              }, (error) => setRemoveProblem(trouble(error)))
              .finally(() => setRemoveBusy(false))
          }}
        />
      )}
      <Quiet small>{t('packages.boardsKeep')}</Quiet>
    </div>
  )
}
