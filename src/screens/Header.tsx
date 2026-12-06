import type { ReactNode } from 'react'

export function Header({ title, left, right }: { title: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <header className="header">
      <div className="header-side">{left}</div>
      <h1>{title}</h1>
      <div className="header-side header-right">{right}</div>
    </header>
  )
}
