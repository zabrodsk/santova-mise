import { Link } from 'react-router'

export default function NotFound() {
  return (
    <main className="page">
      <h1>Nothing here</h1>
      <Link to="/">Back to the mission</Link>
    </main>
  )
}
