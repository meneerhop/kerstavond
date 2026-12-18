import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Route, Routes } from 'react-router-dom'
import './styles.css'
import Home from './pages/Home'
import HostPage from './pages/Host'
import TvPage from './pages/Tv'
import PlayPage from './pages/Play'
import { useCssAssets } from './components/common'
import { configured } from './lib/supabase'

function App() {
  useCssAssets()
  if (!configured) return (
    <div className="home"><div className="card gframe">
      <h2>Supabase is nog niet ingesteld</h2>
      <p className="muted">Maak een bestand <code>.env</code> aan (zie <code>.env.example</code>) met
        VITE_SUPABASE_URL en VITE_SUPABASE_ANON_KEY, of stel deze in als GitHub-secrets. Zie de handleiding (LEESMIJ.md).</p>
    </div></div>
  )
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/host" element={<HostPage />} />
        <Route path="/tv/:code" element={<TvPage />} />
        <Route path="/play" element={<PlayPage />} />
        <Route path="/play/:code" element={<PlayPage />} />
      </Routes>
    </HashRouter>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(<App />)
