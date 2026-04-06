import { motion } from 'framer-motion'
import { User, Mail, Shield, Phone, Camera, ChevronLeft, LogOut, Clock } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useState, useEffect } from 'react'

export default function Profile() {
  const navigate = useNavigate()
  const [user, setUser]       = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState(null)

  useEffect(() => {
    const token = localStorage.getItem('adaura_token')
    if (!token) {
      navigate('/login')
      return
    }

    fetch('http://localhost:8000/auth/profile', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data.detail || 'Failed to load profile')
        }
        return res.json()
      })
      .then((data) => {
        setUser(data)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setLoading(false)
      })
  }, [navigate])

  const handleSignOut = () => {
    localStorage.removeItem('adaura_token')
    localStorage.removeItem('adaura_user')
    sessionStorage.removeItem('isLoggedIn')
    navigate('/login')
  }

  const displayName = user
    ? `${user.first_name} ${user.last_name}`.trim()
    : ''

  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : ''

  const avatarUrl = user?.picture_url
    || (displayName
        ? `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=8b5cf6&color=fff&size=512`
        : '')

  if (loading) {
    return (
      <div className="min-h-screen bg-[#020617] text-white flex items-center justify-center">
        <div className="text-white/50">Loading profile…</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#020617] text-white flex flex-col items-center justify-center gap-4">
        <p className="text-rose-400">{error}</p>
        <button
          onClick={() => navigate('/login')}
          className="px-6 py-2 bg-purple-600 rounded-xl text-sm font-bold"
        >
          Go to Login
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#020617] text-white pt-28 pb-20 px-6 font-['Outfit'] relative overflow-hidden">
      {/* Animated Background Glows */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <motion.div 
          className="absolute top-[-10%] right-[-10%] w-[40vw] h-[40vw] rounded-full mix-blend-screen" 
          style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.15) 0%, transparent 70%)', filter: 'blur(80px)' }}
          animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.5, 0.3] }}
          transition={{ duration: 10, repeat: Infinity }}
        />
        <motion.div 
          className="absolute bottom-[-10%] left-[-10%] w-[30vw] h-[30vw] rounded-full mix-blend-screen" 
          style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.1) 0%, transparent 70%)', filter: 'blur(100px)' }}
          animate={{ scale: [1, 1.1, 1], opacity: [0.2, 0.4, 0.2] }}
          transition={{ duration: 8, repeat: Infinity, delay: 1 }}
        />
      </div>

      <div className="max-w-4xl mx-auto relative z-10">
        {/* Back Button */}
        <button 
          onClick={() => navigate(-1)}
          className="group flex items-center gap-2 text-white/40 hover:text-white transition-all mb-10 bg-white/5 px-4 py-2 rounded-full border border-white/5 hover:border-white/10"
        >
          <ChevronLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
          <span className="text-sm font-medium">Back</span>
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Avatar & Basic Info */}
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-4 space-y-6"
          >
            <div className="glass-card p-10 text-center relative overflow-hidden group">
              {/* Profile Image */}
              <div className="relative inline-block mb-6 group cursor-pointer">
                <div className="w-32 h-32 rounded-full overflow-hidden border-2 border-purple-500/30 p-1 bg-white/5 ring-4 ring-purple-500/10">
                  <img 
                    src={avatarUrl}
                    alt="Profile"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover rounded-full bg-[#111]" 
                  />
                </div>
                <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                  <Camera size={24} className="text-white" />
                </div>
              </div>

              <h2 className="text-2xl font-bold tracking-tight mb-1">{displayName}</h2>
              <p className="text-purple-400 font-semibold text-sm tracking-wide mb-6">{user.email}</p>
              
              <div className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-white/5 border border-white/10">
                <Shield size={14} className="text-emerald-400" />
                <span className="text-xs font-bold text-white/60">Verified AdAura Account</span>
              </div>
            </div>

            <div className="glass-card p-6 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-white/30 mb-2">Account Info</h3>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Clock size={18} className="text-blue-400" />
                  <span className="text-sm text-white/70">Member Since</span>
                </div>
                <span className="text-sm font-bold text-white/50">{memberSince}</span>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Detailed Info */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-8 space-y-6"
          >
            <div className="glass-card p-10 space-y-10">
              <section>
                <h3 className="text-lg font-bold mb-8 flex items-center gap-3 text-white/90">
                  <User size={20} className="text-purple-500" />
                  Personal Information
                </h3>
                <div className="space-y-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-white/30">First Name</label>
                      <div className="text-base text-white/90 px-4 py-3 rounded-xl bg-white/5 border border-white/5 font-medium">{user.first_name}</div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-white/30">Last Name</label>
                      <div className="text-base text-white/90 px-4 py-3 rounded-xl bg-white/5 border border-white/5 font-medium">{user.last_name}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-white/30">Email Address</label>
                      <div className="text-base text-white/90 px-4 py-3 rounded-xl bg-white/5 border border-white/5 font-medium flex items-center gap-2">
                        <Mail size={14} className="text-white/20" />
                        {user.email}
                      </div>
                    </div>
                    {user.contact && (
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-white/30">Contact</label>
                        <div className="text-base text-white/90 px-4 py-3 rounded-xl bg-white/5 border border-white/5 font-medium flex items-center gap-2">
                          <Phone size={14} className="text-white/20" />
                          {user.contact}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>

            {/* Logout Action */}
            <div className="flex justify-end gap-4 mt-8">
              <button 
                onClick={handleSignOut}
                className="group px-8 py-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 font-bold text-sm flex items-center gap-3 hover:bg-rose-500/20 hover:text-rose-300 transition-all"
              >
                <LogOut size={18} className="group-hover:-translate-x-1 transition-transform" />
                Sign Out from AdAura
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  )
}
