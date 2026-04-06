import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import logo from '/logo.jpg'

export default function Navbar() {
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const [currentUser, setCurrentUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('adaura_user') || '{}') } catch { return {} }
  })
  const navigate = useNavigate()
  const location = useLocation()

  // Re-read user from localStorage whenever the route changes
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('adaura_user') || '{}')
      setCurrentUser(stored)
    } catch { /* ignore */ }
  }, [location.pathname])

  const initials = [currentUser.first_name?.[0], currentUser.last_name?.[0]]
    .filter(Boolean).join('').toUpperCase() || 'U'
  const pictureUrl = currentUser.picture_url || null

  const closeMenu = () => setIsProfileOpen(false)

  return (
    <nav className="w-full fixed top-0 left-0 z-50 bg-transparent h-[80px]">
      <div className="w-full h-full flex items-center justify-between px-6">
        <motion.div
          className="flex items-center gap-5 cursor-pointer group"
          onClick={() => navigate('/projects')}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <div className="relative">
            <motion.div
              className="w-12 h-12 rounded-full overflow-hidden border border-white/20 bg-[#0d0c1b] shadow-[0_0_30px_rgba(168,85,247,0.15)] transition-all duration-500 group-hover:shadow-[0_0_40px_rgba(168,85,247,0.3)] group-hover:border-white/40"
              whileHover={{ scale: 1.05 }}
            >
              <img
                src="/logo.jpg"
                alt="AdAura Branding"
                className="w-full h-full object-cover scale-[1.65] transition-transform duration-700 group-hover:scale-[1.8]"
              />
            </motion.div>
            <div className="absolute inset-0 bg-purple-500/20 blur-2xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
          </div>

          <div className="flex flex-col justify-center">
            <span className="text-3xl font-black tracking-[-0.05em] leading-tight text-white transition-all duration-500 group-hover:tracking-[0.01em]">
              AdAura
            </span>
            <span className="text-[11px] font-bold tracking-[0.6em] uppercase text-purple-300 transition-all duration-500 group-hover:text-white group-hover:tracking-[0.7em]">
              Studio
            </span>
          </div>
        </motion.div>

        <div className="flex items-center gap-8">
          <div className="relative">
            <button
              onClick={() => setIsProfileOpen(prev => !prev)}
              className="relative w-10 h-10 rounded-full flex items-center justify-center transition-all bg-purple-600/20 hover:bg-purple-600/30 border border-white/10 overflow-hidden"
            >
              {pictureUrl
                ? <img src={pictureUrl} alt="avatar" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                : <span className="text-white font-medium text-sm">{initials}</span>
              }
            </button>

            <AnimatePresence>
              {isProfileOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  className="absolute right-0 mt-3 w-56 rounded-2xl bg-[#0f172a]/95 backdrop-blur-xl border border-white/10 p-2 shadow-[0_10px_40px_rgba(0,0,0,0.5)] z-[200] flex flex-col gap-1"
                >
                  <button onClick={() => { closeMenu(); navigate('/profile') }} className="w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium text-gray-300 hover:bg-white/10 hover:text-white transition flex items-center gap-3 underline-offset-4 active:scale-95">
                    <span>Profile Info</span>
                  </button>
                  <button onClick={() => { closeMenu(); navigate('/projects') }} className="w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium text-cyan-400 bg-white/5 hover:bg-white/10 transition flex items-center gap-3">
                    <span>Dashboard</span>
                  </button>
                  <button onClick={() => { closeMenu(); document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth' }) }} className="w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium text-gray-300 hover:bg-white/10 hover:text-white transition flex items-center gap-3">
                    <span>Library</span>
                  </button>
                  <div className="h-[1px] w-full bg-white/10 my-1"></div>
                  <button onClick={() => { closeMenu(); localStorage.removeItem('adaura_token'); localStorage.removeItem('adaura_user'); sessionStorage.removeItem('isLoggedIn'); navigate('/login') }} className="w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium text-red-400 hover:bg-red-500/10 hover:text-red-300 transition flex items-center gap-3 mt-1">
                    <span>Log Out</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </nav>
  )
}
