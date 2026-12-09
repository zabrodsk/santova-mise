import { Route, Routes } from 'react-router'
import { useHashScroll } from './hashScroll'
import Admin from './pages/Admin'
import Delivery from './pages/Delivery'
import Flake from './pages/Flake'
import Invite from './pages/Invite'
import Mission from './pages/Mission'
import NotFound from './pages/NotFound'
import Track from './pages/Track'
import { usePhaseSync } from './phase'

export default function App() {
  usePhaseSync()
  useHashScroll()
  return (
    <Routes>
      <Route path="/" element={<Mission />} />
      <Route path="/track" element={<Track />} />
      <Route path="/i/:code" element={<Invite />} />
      <Route path="/f/:id" element={<Flake />} />
      <Route path="/d/:key" element={<Delivery />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
