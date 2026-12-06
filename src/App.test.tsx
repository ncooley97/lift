import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { App } from './App'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('App shell', () => {
  it('shows the five bottom tabs', () => {
    renderAt('/')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const labels = Array.from(nav.querySelectorAll('a')).map((a) => a.textContent)
    expect(labels).toEqual(['Today', 'Workouts', 'Programs', 'Exercises', 'History'])
  })

  it('switches screens from the tabs', () => {
    renderAt('/')
    fireEvent.click(screen.getByRole('link', { name: 'Programs' }))
    expect(screen.getByRole('heading', { name: 'Programs' })).toBeTruthy()
  })

  it('opens Settings from the Today header', () => {
    renderAt('/')
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy()
  })
})
