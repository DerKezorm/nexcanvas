/** The cards of the module immich stand where nexnotes has them: My account › Connections after "Auf diesem Gerät
 * installieren" and "Andere nex-Apps" (module verbinden) and before the keys; Server › Connections after "Andere
 * nex-Apps" and before "Schnittstellen". */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'

import { AreaContent } from '../pages/settings/SettingsAreas'

vi.mock('../pwa/InstallCard', () => ({ InstallCard: () => <section data-card="install" /> }))
vi.mock('../tokens/KeysCards', () => ({
  AllKeys: () => <section data-card="all-keys" />,
  ConnectionKeys: () => <section data-card="keys" />,
  Interfaces: () => <section data-card="interfaces" />,
}))
vi.mock('../connect/AppsArea', () => ({
  AppsArea: () => <section data-card="nex-apps" />,
  AppsOperator: () => <section data-card="nex-apps-operator" />,
}))
vi.mock('./Cards', () => ({
  ImmichAccountCard: () => <section data-card="immich" />,
  ImmichServerCard: () => <section data-card="immich-operator" />,
}))

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let host: HTMLElement

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

async function cards(area: 'connections' | 'server-connections'): Promise<string[]> {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <AreaContent area={area} />
      </MemoryRouter>,
    ),
  )
  return [...host.querySelectorAll('[data-card]')].map((card) => card.getAttribute('data-card') ?? '')
}

describe('the cards of Immich in the settings', () => {
  it('stand under My account › Connections after installing and before the keys', async () => {
    expect(await cards('connections')).toEqual(['install', 'nex-apps', 'immich', 'keys'])
  })

  it('stand under Server › Connections before the interfaces', async () => {
    expect(await cards('server-connections')).toEqual(['nex-apps-operator', 'immich-operator', 'interfaces'])
  })
})
