import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { App } from '../App'
import { LifterProvider } from '../auth/lifter'
import type { SignIn } from '../auth/api'
import { saveProfileName, saveRecord, setMeta } from '../data'
import { resetSyncForTests } from './controller'
import { SYNC_EMAIL } from './engine'
import { fakeServer } from './fakeServer'
import { newDeviceRestore } from '.'

const nathan = 'nathan@example.com'

function renderApp(path: string, server: ReturnType<typeof fakeServer>, signIn?: SignIn) {
  resetSyncForTests(server.fetch)
  return render(
    <LifterProvider checkSignIn={async () => signIn ?? { state: 'signed-in', email: server.signedInAs }} restore={newDeviceRestore}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </LifterProvider>,
  )
}

describe('a new device', () => {
  it('pulls the lifter’s data before showing anything, so a returning lifter skips naming', async () => {
    const server = fakeServer(nathan)
    server.put('profile', { id: 'profile', name: 'Nathan', updatedAt: 1, deleted: false })
    renderApp('/', server)
    expect(await screen.findByText('Loading your data…')).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Today' })).toBeTruthy()
    expect(screen.queryByPlaceholderText('Your name')).toBeNull()
  })

  it('falls through to naming when offline', async () => {
    const server = fakeServer(nathan)
    server.respondWith = () => {
      throw new TypeError('Failed to fetch')
    }
    renderApp('/', server)
    expect(await screen.findByPlaceholderText('Your name')).toBeTruthy()
  })

  it('doesn’t pull first when the device already has data', async () => {
    const server = fakeServer(nathan)
    await saveProfileName('Nathan')
    renderApp('/', server)
    expect(await screen.findByRole('heading', { name: 'Today' })).toBeTruthy()
    expect(server.calls).toEqual([])
  })
})

describe('Settings sync', () => {
  it('shows pending changes and last synced, and syncs now', async () => {
    const server = fakeServer(nathan)
    await saveProfileName('Nathan')
    await saveRecord('exercises', { name: 'Squat' })
    renderApp('/settings', server)

    const section = await screen.findByRole('region', { name: 'Sync' })
    await expect.poll(() => section.textContent).toContain('Pending changes2')
    expect(section.textContent).toContain('Last syncedNever')

    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    await expect.poll(() => section.textContent).toContain('Pending changes0')
    expect(section.textContent).toContain('Last syncedjust now')
    expect(server.records()).toHaveLength(2)
  })

  it('says sync is paused when signed in as someone else', async () => {
    const server = fakeServer('wife@example.com')
    await saveProfileName('Nathan')
    await setMeta(SYNC_EMAIL, nathan)
    renderApp('/settings', server)

    fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }))
    expect(
      await screen.findByText(
        'This phone’s data belongs to nathan@example.com. You’re signed in as wife@example.com, so sync is paused.',
      ),
    ).toBeTruthy()
    expect(server.records('nathan@example.com')).toEqual([])
  })

  it('says signed out without blocking the screen', async () => {
    const server = fakeServer(nathan)
    await saveProfileName('Nathan')
    await setMeta(SYNC_EMAIL, nathan)
    server.respondWith = () => new Response('<html>Sign in</html>')
    renderApp('/settings', server, { state: 'signed-out' })

    fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }))
    expect(await screen.findByText(/Signed out\. Sign in again to sync/)).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Sign in again' }).length).toBeGreaterThan(0)
  })
})
