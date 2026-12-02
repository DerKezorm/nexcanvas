/**
 * nexcanvas' own areas of My account: "Bereiche" (the own spaces with their members, teams and shape packages, and the
 * spaces in the bin), "Teams" and "Formen" (which packages the own library shows); and of the server "Formen für alle".
 * As 0.10.0 had them under Settings › Spaces and Teams, My account › Shapes and Server › Shapes; the packages of a space
 * open from `?packages=<id>` as before.
 */
import { Box, LogOut, RotateCcw, Shapes, Share2, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

import { api } from '../../api/client'
import { useBoards, type Space } from '../../board/store'
import { Avatar } from '../../components/Avatar'
import { Dialog } from '../../components/Dialog'
import { LibraryChoice } from '../../components/LibraryChoice'
import { PackageList } from '../../components/ShapePackages'
import { SpaceShareDialog } from '../../components/SpaceShareDialog'
import { TeamBadge, TeamRightsDialog, TeamsCard } from '../../components/Teams'
import { useAuth } from '../../state/auth'
import { Button, Card, ConfirmDialog, Row, Rows } from '../../vendor/nexui'
import { troubleText, useAction } from './actions'
import { Outcome } from './Outcome'

type Binned = { id: number; name: string; color: string; deleted_at: string }

export function SpacesArea() {
  const { t } = useTranslation()
  const boards = useBoards()
  const [sharing, setSharing] = useState<Space | null>(null)
  const [leaving, setLeaving] = useState<Space | null>(null)
  const leave = useAction()
  const { me } = useAuth()
  const [teamsOf, setTeamsOf] = useState<Space | null>(null)
  const [params, setParams] = useSearchParams()
  const asked = Number(params.get('packages')) || null
  const packagesOf = boards.spaces.find((s) => s.id === asked) ?? null
  const [bin, setBin] = useState<Binned[]>([])
  const action = useAction()
  useEffect(() => {
    api<Binned[]>('/api/spaces/bin').then(setBin, () => undefined)
  }, [])
  return (
    <>
      <Card id="spaces" icon={Box} title={t('settings.spacesMine')} subtitle={t('settings.spacesHint')}>
        <Rows>
          {boards.spaces.map((s) => (
            <Row
              key={s.id}
              lead={<span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />}
              name={s.name}
              sub={`${t(`roles.${s.role}`)} · ${t('boards.count', { count: s.boards })}`}
              detail={
                <span className="hidden -space-x-1.5 sm:flex">
                  {s.members.slice(0, 5).map((m) => (
                    <Avatar key={m.id} person={m} className="h-6 w-6 text-[11px]" ring />
                  ))}
                  {s.teams.map((grant) => (
                    <TeamBadge key={`t${grant.id}`} team={grant} className="h-6 w-6 text-[11px] ring-2 ring-ink-950" />
                  ))}
                </span>
              }
              action={
                <span className="flex flex-wrap gap-2">
                  {s.role === 'manage' && (
                    <Button size="sm" kind="secondary" icon={Shapes} onClick={() => setParams({ packages: String(s.id) }, { replace: true })} testId={`space-packages-${s.id}`}>
                      {t('packages.title')}
                    </Button>
                  )}
                  {s.role === 'manage' ? (
                    <Button size="sm" kind="secondary" icon={Share2} onClick={() => setSharing(s)} testId={`space-share-${s.id}`}>
                      {t('share.button')}
                    </Button>
                  ) : (
                    <Button size="sm" kind="secondary" icon={LogOut} onClick={() => setLeaving(s)} testId={`space-leave-${s.id}`}>
                      {t('space.leave')}
                    </Button>
                  )}
                  <Button size="sm" kind="secondary" icon={UsersRound} onClick={() => setTeamsOf(s)} testId={`space-teams-${s.id}`}>
                    {t('settings.tabs.teams')}
                  </Button>
                </span>
              }
              testId={`space-${s.id}`}
            />
          ))}
        </Rows>
      </Card>
      {bin.length > 0 && (
        <Card id="spaces-bin" icon={RotateCcw} title={t('settings.spacesBin')} subtitle={t('settings.spacesBinHint')}>
          <Rows>
            {bin.map((s) => (
              <Row
                key={s.id}
                lead={<span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />}
                name={s.name}
                action={
                  <Button
                    size="sm"
                    kind="secondary"
                    icon="RotateCcw"
                    busy={action.busy}
                    onClick={() =>
                      void action.run(async () => {
                        await api(`/api/spaces/${s.id}/restore`, { method: 'POST' })
                        setBin((list) => list.filter((x) => x.id !== s.id))
                        await boards.refresh()
                      })
                    }
                    testId={`space-restore-${s.id}`}
                  >
                    {t('files.restore')}
                  </Button>
                }
              />
            ))}
          </Rows>
          <Outcome problem={action.problem} />
        </Card>
      )}
      {sharing && <SpaceShareDialog spaceId={sharing.id} name={sharing.name} onClose={() => setSharing(null)} />}
      {leaving && (
        <ConfirmDialog
          title={t('space.leaveTitle', { name: leaving.name })}
          text={t('space.leaveText')}
          confirm={{ label: t('space.leave'), kind: 'danger', icon: 'LogOut' }}
          cancel={t('common.cancel')}
          closeLabel={t('common.close')}
          busy={leave.busy}
          error={troubleText(leave.problem) || undefined}
          onCancel={() => {
            setLeaving(null)
            leave.clear()
          }}
          onConfirm={() =>
            void leave.run(async () => {
              await api(`/api/sharing/space/${leaving.id}/people/${me?.id ?? 0}`, { method: 'DELETE' })
              setLeaving(null)
              await boards.refresh()
            })
          }
        />
      )}
      {teamsOf && <TeamRightsDialog space={teamsOf} onClose={() => setTeamsOf(null)} />}
      {packagesOf && (
        <Dialog title={t('packages.spaceTitle', { space: packagesOf.name })} onClose={() => setParams({}, { replace: true })} wide>
          <p className="mb-3 text-sm text-mist-500">{t('packages.spaceText')}</p>
          <PackageList space={packagesOf.id} canChange={packagesOf.role === 'manage'} />
        </Dialog>
      )}
    </>
  )
}

export function TeamsArea() {
  return <TeamsCard />
}

export function ShapesArea() {
  const { me } = useAuth()
  return me ? <LibraryChoice me={me} /> : null
}

export function ServerShapesArea() {
  const { t } = useTranslation()
  return (
    <Card id="shape-packages" icon={Shapes} title={t('packages.serverTitle')} subtitle={t('packages.serverText')}>
      <PackageList space={null} canChange />
    </Card>
  )
}
