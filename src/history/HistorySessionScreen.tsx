import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Header } from '../screens/Header'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { deleteSession, getSession, useLive } from '../data'
import { SessionSummary } from '../session/SessionSummary'

/**
 * /history/:id: a finished Session's summary. Edit this session reopens it in
 * the grid (Done there comes back here); Delete tombstones it after a confirm.
 */
export function HistorySessionScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const session = useLive(async () => (await getSession(id)) ?? null, [id])
  const [confirming, setConfirming] = useState(false)

  const back = (
    <Link to="/history" className="header-button">
      ‹ History
    </Link>
  )

  if (session === undefined) return <Header title="" left={back} />
  if (session === null) {
    return (
      <>
        <Header title="Session" left={back} />
        <p className="empty">This session was deleted or isn’t on this phone.</p>
      </>
    )
  }

  const remove = async () => {
    setConfirming(false)
    navigate('/history', { replace: true })
    await deleteSession(session.id)
  }

  return (
    <>
      <Header title="Session" left={back} />
      <SessionSummary
        session={session}
        onEdit={() => navigate(`/session/${session.id}`, { state: { returnTo: `/history/${session.id}` } })}
      />
      <div className="page-actions history-actions">
        <button type="button" className="link-button muted-button" onClick={() => setConfirming(true)}>
          Delete session
        </button>
      </div>
      {confirming && (
        <ConfirmSheet
          title="Delete this session?"
          message="Its logged sets are removed from History, last time and Next up."
          confirmLabel="Delete"
          onConfirm={remove}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  )
}
