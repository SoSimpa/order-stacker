import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Layers, LogOut } from 'lucide-react'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'

function App() {
  const [token, setToken] = useState(localStorage.getItem('access_token'))

  useEffect(() => {
    const stored = localStorage.getItem('access_token')
    if (stored) setToken(stored)
  }, [])

  const logout = () => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
    setToken(null)
  }

  return (
    <BrowserRouter>
      <div className="min-h-screen">
        {token && (
          <nav className="border-b border-zinc-800 bg-zinc-900/80 backdrop-blur sticky top-0 z-10">
            <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold">
                <Layers className="w-5 h-5 text-emerald-400" />
                Order Stacker
              </div>
              <button
                onClick={logout}
                className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </nav>
        )}

        <Routes>
          <Route
            path="/login"
            element={token ? <Navigate to="/" /> : <LoginPage onLogin={setToken} />}
          />
          <Route
            path="/"
            element={token ? <DashboardPage token={token} /> : <Navigate to="/login" />}
          />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App
