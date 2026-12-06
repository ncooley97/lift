import { Header } from './Header'

export function PlaceholderScreen({ title }: { title: string }) {
  return (
    <>
      <Header title={title} />
      <section className="placeholder">
        <p>Coming soon.</p>
      </section>
    </>
  )
}
