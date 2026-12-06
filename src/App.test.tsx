import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { App } from './App'
import { LifterProvider } from './auth/lifter'
import type { SignIn } from './auth/api'
import { getProfile, saveProfileName } from './data'

const signedIn: SignIn = { state: 'signed-in', email: 'lifter@example.com' }

function renderAt(path: string, signIn: SignIn = signedIn) {
  return render(
    <LifterProvider checkSignIn={async () => signIn}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </LifterProvider>,
  )
}

describe('first launch', () => {
  it('asks for a name, stores the Profile, then shows Today', async () => {
    renderAt('/')
    await screen.findByText('Signed in as lifter@example.com')
    fireEvent.change(screen.getByPlaceholderText('Your name'), { target: { value: 'Nathan' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('heading', { name: 'Today' })).toBeTruthy()
    expect((await getProfile())?.name).toBe('Nathan')
  })

  it('offers sign in when Access says signed out', async () => {
    renderAt('/', { state: 'signed-out' })
    const link = await screen.findByRole('link', { name: 'Sign in' })
    expect(link.getAttribute('href')).toBe('/api/auth/login')
  })
})

describe('App shell', () => {
  async function named(path: string, signIn?: SignIn) {
    await saveProfileName('Nathan')
    renderAt(path, signIn)
    await screen.findByRole('navigation', { name: 'Main' })
  }

  it('shows the five bottom tabs', async () => {
    await named('/')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const labels = Array.from(nav.querySelectorAll('a')).map((a) => a.textContent)
    expect(labels).toEqual(['Today', 'Workouts', 'Programs', 'Exercises', 'History'])
  })

  it('switches screens from the tabs', async () => {
    await named('/')
    fireEvent.click(screen.getByRole('link', { name: 'Programs' }))
    expect(screen.getByRole('heading', { name: 'Programs' })).toBeTruthy()
  })

  it('opens Settings from the Today header', async () => {
    await named('/')
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy()
  })

  it('keeps working with a banner to sign in again when signed out', async () => {
    await named('/', { state: 'signed-out' })
    const banner = await screen.findByRole('status')
    expect(banner.textContent).toContain('Signed out')
    expect(screen.getByRole('link', { name: 'Sign in again' }).getAttribute('href')).toBe('/api/auth/login')
    expect(screen.getByRole('heading', { name: 'Today' })).toBeTruthy()
  })

  it('shows no banner while offline', async () => {
    await named('/', { state: 'offline' })
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('Settings', () => {
  it('shows the email and saves a new name', async () => {
    await saveProfileName('Nathan')
    renderAt('/settings')
    expect(await screen.findByText('lifter@example.com')).toBeTruthy()
    const input = screen.getByDisplayValue('Nathan')
    fireEvent.change(input, { target: { value: 'Nate' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }))
    await screen.findByDisplayValue('Nate')
    await expect.poll(async () => (await getProfile())?.name).toBe('Nate')
  })

  it('offers Sign in again when signed out', async () => {
    await saveProfileName('Nathan')
    renderAt('/settings', { state: 'signed-out' })
    expect(await screen.findAllByRole('link', { name: 'Sign in again' })).toHaveLength(2)
  })
})
