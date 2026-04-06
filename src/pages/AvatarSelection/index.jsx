import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { RefreshCw, Check } from 'lucide-react'

import WorkflowLayout from '../../components/layout/WorkflowLayout'
import ShimmerCard      from '../../components/common/ShimmerCard'
import { useAdaura }    from '../../context/AdauraContext'
import { fetchAvatars } from '../../services/api'

// ─── Gender options ────────────────────────────────────────────────────────
const GENDER_OPTIONS = [
  { value: 'female',    label: 'Female'    },
  { value: 'male',      label: 'Male'      },
  { value: 'nonbinary', label: 'Non-binary' },
]

export default function AvatarSelection() {
  const navigate = useNavigate()
  const { selectedAvatar, setSelectedAvatar } = useAdaura()

  const [gender,    setGender]    = useState('female')
  const [avatars,   setAvatars]   = useState([])
  const [isLoading, setIsLoading] = useState(false)

  // ── Load avatars whenever gender changes ──
  const loadAvatars = async (g) => {
    setIsLoading(true)
    setAvatars([])
    try {
      const data = await fetchAvatars(g)
      setAvatars(data.avatars)
    } catch (err) {
      console.error('[AvatarSelection] fetchAvatars failed:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => { loadAvatars(gender) }, [gender])

  const handleGenderChange = (g) => {
    setGender(g)
    setSelectedAvatar(null)
  }

  const handleContinue = () => {
    if (!selectedAvatar) return
    navigate('/compose')
  }

  return (
    <WorkflowLayout
      currentStep={2}
      stepName="Avatar"
      title={<>Choose Your <span className="gradient-text">AI Avatar</span></>}
      subtitle="Pick the perfect spokesperson. Your avatar will deliver your script naturally in the final ad."
      onStepClick={(to) => { if (to && to !== '/avatar') navigate(to) }}
    >
      <div className="max-w-5xl mx-auto relative pb-28">
        
        {/* ── Gender toggle ──────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="flex justify-center mb-12"
        >
          <div className="inline-flex gap-1 p-1 bg-white/[0.02] rounded-2xl border border-white/10 backdrop-blur-md">
            {GENDER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleGenderChange(opt.value)}
                className={[
                  'px-8 py-3 rounded-xl text-[11px] font-bold uppercase tracking-[0.1em] transition-all duration-300',
                  gender === opt.value
                    ? 'bg-gradient-to-r from-purple-500 to-blue-500 text-white shadow-[0_0_20px_rgba(168,85,247,0.3)]'
                    : 'text-white/30 hover:text-white/60',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </motion.div>

        {/* ── Avatar grid ────────────────────────────────────────────────── */}
        <AnimatePresence mode="wait">
          {isLoading ? (
            <motion.div
              key="skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-12"
            >
              {Array.from({ length: 8 }).map((_, i) => (
                <ShimmerCard key={i} />
              ))}
            </motion.div>
          ) : (
            <motion.div
              key={`grid-${gender}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-12"
            >
              {avatars.map((avatar, i) => (
                <AvatarCard
                  key={avatar.id}
                  avatar={avatar}
                  index={i}
                  isSelected={selectedAvatar?.id === avatar.id}
                  onSelect={() => setSelectedAvatar(avatar)}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Navigation ── */}
        <div className="mt-20 flex justify-between items-center w-full pt-10 border-t border-white/[0.03]">
          <button onClick={() => navigate('/gender')} className="text-white/20 hover:text-white transition-all text-xs font-light tracking-[0.2em] flex items-center gap-3 uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            BACK
          </button>
          <button
            onClick={handleContinue}
            disabled={!selectedAvatar}
            className={`group flex items-center gap-4 transition-all font-light tracking-[0.2em] text-xs uppercase ${selectedAvatar ? 'text-white/60 hover:text-white cursor-pointer' : 'text-white/10 cursor-not-allowed'}`}
          >
            CONTINUE
            <div className={`w-8 h-px transition-all ${selectedAvatar ? 'bg-white/10 group-hover:w-12 group-hover:bg-white/40' : 'bg-white/5'}`} />
          </button>
        </div>

        {/* ── Refresh Button ── */}
        <button
          onClick={() => loadAvatars(gender)}
          disabled={isLoading}
          className="mt-12 mx-auto flex items-center gap-2 text-white/10 hover:text-white/30 text-[10px] tracking-widest font-bold uppercase transition-colors disabled:opacity-0"
        >
          <RefreshCw size={10} className={isLoading ? 'animate-spin' : ''} />
          Refresh Registry
        </button>
      </div>

      {/* ── Floating selection indicator ────────────────────────────────── */}
      <AnimatePresence>
        {selectedAvatar && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0,  scale: 1    }}
            exit={{    opacity: 0, y: 24, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50
                       glass-card flex items-center gap-4 px-6 py-4
                       shadow-[0_20px_50px_rgba(0,0,0,0.4),0_0_30px_rgba(124,58,237,0.2)] rounded-3xl border-white/10"
          >
            <div className="w-10 h-10 rounded-full overflow-hidden border border-white/20">
              <img src={selectedAvatar.imageUrl} alt="Selected avatar" className="w-full h-full object-cover" />
            </div>
            <div className="w-6 h-6 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <Check size={12} className="text-emerald-400" strokeWidth={3} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </WorkflowLayout>
  )
}

// ─── Avatar card ────────────────────────────────────────────────────────────
function AvatarCard({ avatar, index, isSelected, onSelect }) {
  return (
    <motion.button
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: index * 0.05, type: 'spring', stiffness: 260, damping: 22 }}
      onClick={onSelect}
      className={[
        'relative glass-card overflow-hidden transition-all duration-250 cursor-pointer w-full aspect-[3/4]',
        isSelected
          ? 'border-purple-500/60 shadow-[0_0_28px_rgba(124,58,237,0.35)]'
          : 'hover:border-white/20',
      ].join(' ')}
    >
      {/* Check badge */}
      <AnimatePresence>
        {isSelected && (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 20 }}
            className="absolute top-3 right-3 w-6 h-6 rounded-full
                       bg-gradient-to-br from-purple-600 to-blue-500
                       flex items-center justify-center
                       shadow-[0_0_10px_rgba(124,58,237,0.6)] z-10"
          >
            <Check size={11} className="text-white" strokeWidth={3} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Avatar photo */}
      <img
        src={avatar.imageUrl}
        alt="avatar"
        loading="lazy"
        className="w-full h-full object-contain absolute inset-0 bg-black"
      />


    </motion.button>
  )
}
