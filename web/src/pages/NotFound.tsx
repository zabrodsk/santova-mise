import { Link } from 'react-router'

export default function NotFound() {
  return (
    <main className="page">
      <h1>Tady nic není</h1>
      <Link to="/">Zpět na misi</Link>
    </main>
  )
}
