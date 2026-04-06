import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Users, User2, User, Sparkles, ChevronRight, RefreshCw, Check, Plus, Lock } from 'lucide-react'

import WorkflowLayout from '../../components/layout/WorkflowLayout'
import Button from '../../components/common/Button'
import ShimmerCard from '../../components/common/ShimmerCard'
import { useAdaura } from '../../context/AdauraContext'
import { fetchAvatars, saveAvatarToProduct, fetchProduct } from '../../services/api'

/**
 * GenderAvatarSelection — Unified Step 2 of the Adaura workflow.
 * 
 * FLOW:
 * 1. User selects a gender (Male, Female, Non-Binary)
 * 2. Avatars for that gender load below on the same page
 * 3. User selects an avatar from the list
 * 4. Continues to /compose
 * 
 * NO PAGE NAVIGATION — everything is on one smooth, continuous UI.
 */

const C = {
  bg: '#020617',
  surface: '#0f172a',
  surfaceLight: '#111827',
  purple: '#8b5cf6',
  purpleLight: '#a855f7',
  blue: '#3b82f6',
  textMain: '#ffffff',
  textSub: '#94a3b8',
  border: 'rgba(148,163,184,0.25)',
};

const STEPS = [
  { id: 1, label: 'Details' },
  { id: 2, label: 'Gender' },
  { id: 3, label: 'Avatar' },
  { id: 4, label: 'Compose' },
  { id: 5, label: 'Script' },
  { id: 6, label: 'Storyboard' },
  { id: 7, label: 'Preview' },
  { id: 8, label: 'Export' },
];

const GENDER_OPTIONS = [
  {
    value: 'male',
    label: 'Male',
    icon: User,
    description: 'Male presenter style',
  },
  {
    value: 'female',
    label: 'Female',
    icon: User2,
    description: 'Female presenter style',
  },
]

export default function GenderAvatarSelection() {
  const navigate = useNavigate()
  const { productId, setSelectedAvatar } = useAdaura()

  const [selectedGender, setSelectedGender] = useState('female')
  const [selectedAvatar, setSelectedAvatarState] = useState(null)
  const [avatars, setAvatars] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [showCustomInput, setShowCustomInput] = useState(false)
  const [customPrompt, setCustomPrompt] = useState('')
  // Track the previously-saved avatar image URL so we can highlight it after avatars load
  const [savedAvatarImageUrl, setSavedAvatarImageUrl] = useState(null)
  const [isLocked, setIsLocked] = useState(false)

  const LOCKED_STATUSES = ['video_generating', 'videos_generated', 'video_merged', 'exported']

  // ────────────────────────────────────────────────────────────
  // Hydrate from backend on resume
  // ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!productId) return
    fetchProduct(productId)
      .then((product) => {
        if (product.avatar_gender) {
          setSelectedGender(product.avatar_gender)
        }
        if (product.avatar_source_url) {
          setSavedAvatarImageUrl(product.avatar_source_url)
        }
        if (LOCKED_STATUSES.includes(product.status)) setIsLocked(true)
      })
      .catch((err) => console.warn('[GenderAvatarSelection] Could not restore product state:', err))
  }, [productId])

  // ────────────────────────────────────────────────────────────
  // Load avatars whenever gender changes
  // ────────────────────────────────────────────────────────────
  useEffect(() => {
    loadAvatars(selectedGender)
  }, [selectedGender])

  // ────────────────────────────────────────────────────────────
  // Once avatars load, highlight the previously saved one
  // Runs when either avatars list or savedAvatarImageUrl changes
  // so it works regardless of which resolves first
  // ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!savedAvatarImageUrl || avatars.length === 0) return
    const match = avatars.find((a) => a.imageUrl === savedAvatarImageUrl)
    if (match) {
      setSelectedAvatarState(match)
      setSelectedAvatar({ ...match, gender: selectedGender })
    } else {
      // Log to help debug mismatches
      console.log('[GenderAvatarSelection] No avatar match found.', { savedAvatarImageUrl, availableUrls: avatars.map(a => a.imageUrl) })
    }
  }, [avatars, savedAvatarImageUrl])

  const loadAvatars = async (gender) => {
    setIsLoading(true)
    setAvatars([])
    setShowCustomInput(false)
    setCustomPrompt('')
    try {
      const data = await fetchAvatars(gender)
      setAvatars(data.avatars)
    } catch (err) {
      console.error('[GenderAvatarSelection] fetchAvatars failed:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleGenderSelect = (gender) => {
    setSelectedGender(gender)
  }

  const handleAvatarSelect = (avatar) => {
    if (selectedAvatar?.id === avatar.id) {
       setSelectedAvatarState(null)
       setShowCustomInput(false)
    } else {
       setSelectedAvatarState(avatar)
       setShowCustomInput(false)
       setSaveError('')
    }
  }

  const handleContinue = async () => {
    if (!selectedAvatar || isSaving) return
    setIsSaving(true)
    setSaveError('')
    try {
      await saveAvatarToProduct(productId, {
        gender:   selectedGender,
        imageUrl: selectedAvatar.imageUrl,
      })
      setSelectedAvatar({ ...selectedAvatar, gender: selectedGender })
      navigate('/compose')
    } catch (err) {
      console.error('[GenderAvatarSelection] saveAvatarToProduct failed:', err)
      setSaveError(err.message || 'Failed to save avatar. Please try again.')
      setIsSaving(false)
    }
  }

  return (
    <WorkflowLayout
      currentStep={2}
      stepName="Avatar"
      title={<>Select Your <span className="bg-gradient-to-r from-purple-400 via-pink-500 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">Avatar</span></>}
      subtitle="Choose the perfect AI presenter that embodies your brand's unique identity."
      onStepClick={(to) => { if (to && to !== '/gender') navigate(to) }}
    >
      <div className="relative pb-28">

        {/* ── SECTION 1: Gender Selection ────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-16"
        >
          <div className="mb-8 text-center">
            <h2 className="text-xl font-semibold text-white mb-2 tracking-wide">Select Gender</h2>
            <div className="h-0.5 w-12 bg-gradient-to-r from-purple-500 to-blue-500 mx-auto rounded-full" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-2xl mx-auto">
            {GENDER_OPTIONS.map((option, idx) => {
              const Icon = option.icon
              const isSelected = selectedGender === option.value
              
              return (
                <motion.button
                  key={option.value}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + idx * 0.05 }}
                  onClick={() => !isLocked && handleGenderSelect(option.value)}
                  disabled={isLocked}
                  className={[
                    'relative p-6 rounded-2xl border transition-all duration-300 text-center overflow-hidden',
                    'backdrop-blur-sm',
                    isSelected
                      ? 'border-transparent bg-white/10 shadow-[0_16px_40px_rgba(139,92,246,0.15)]'
                      : 'border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20',
                  ].join(' ')}
                >
                  {isSelected && (
                    <div className="absolute inset-[0px] rounded-2xl pointer-events-none overflow-hidden" style={{ padding: '2px', WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }}>
                      <motion.div className="absolute left-[-100%] top-[-100%] w-[300%] h-[300%] origin-center" style={{ background: 'conic-gradient(from 0deg, #a855f7, #ec4899, #3b82f6, #a855f7)' }} animate={{ rotate: [0, 360] }} transition={{ duration: 4, repeat: Infinity, ease: 'linear' }} />
                    </div>
                  )}
                  <motion.div
                    animate={{ scale: isSelected ? 1.1 : 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                    className={[
                      'w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3 transition-all duration-300',
                      isSelected
                        ? 'bg-gradient-to-br from-purple-600 to-blue-500'
                        : 'bg-white/10',
                    ].join(' ')}
                  >
                    <Icon size={24} className={isSelected ? 'text-white' : 'text-white/60'} />
                  </motion.div>
                  
                  <h3 className={[
                    'text-lg font-semibold mb-1 transition-colors duration-300',
                    isSelected ? 'text-white' : 'text-white/70',
                  ].join(' ')}>
                    {option.label}
                  </h3>
                  
                  <p className={[
                    'text-xs transition-colors duration-300',
                    isSelected ? 'text-white/60' : 'text-white/40',
                  ].join(' ')}>
                    {option.description}
                  </p>

                  {/* Check badge */}
                  <AnimatePresence>
                    {isSelected && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                        className="absolute top-3 right-3 w-5 h-5 rounded-full
                                   bg-gradient-to-br from-emerald-500 to-emerald-600
                                   flex items-center justify-center
                                   shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                      >
                        <Check size={12} className="text-white" strokeWidth={3} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.button>
              )
            })}
          </div>
        </motion.div>

        {/* ── SECTION 2: Avatar Selection ────────────────────────── */}
        <motion.div
          key={`avatar-section-${selectedGender}`}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mb-16"
        >
          <div className="mb-8 flex items-center justify-between px-2">
            <div>
              <h2 className="text-xl font-semibold text-white mb-1 tracking-wide">Choose Avatar</h2>
              <div className="h-0.5 w-12 bg-gradient-to-r from-purple-500 to-blue-500 rounded-full" />
            </div>
          </div>

          {/* Avatar grid */}
          <AnimatePresence mode="wait">
            {isLoading ? (
              <motion.div
                key="skeleton"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4"
              >
                {Array.from({ length: 6 }).map((_, i) => (
                  <ShimmerCard key={i} />
                ))}
              </motion.div>
            ) : (
              <motion.div
                key={`grid-${selectedGender}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4"
              >
                {avatars.map((avatar, i) => (
                  <AvatarCard
                    key={avatar.id}
                    avatar={avatar}
                    index={i}
                    isSelected={selectedAvatar?.id === avatar.id}
                    onSelect={() => !isLocked && handleAvatarSelect(avatar)}
                    disabled={isLocked}
                  />
                ))}

                {/* Custom Avatar Card — hidden when locked */}
                {!isLoading && !isLocked && (
                  <motion.button
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: avatars.length * 0.05, type: 'spring' }}
                    onClick={() => {
                      setSelectedAvatarState({ id: 'custom', name: 'Custom' })
                      setShowCustomInput(true)
                    }}
                    className={[
                      'relative glass-card p-4 text-left transition-all duration-250 cursor-pointer w-full flex flex-col items-center justify-center min-h-[220px]',
                      showCustomInput
                        ? 'border-purple-500/60 bg-purple-500/10 shadow-[0_0_28px_rgba(124,58,237,0.35)]'
                        : 'hover:border-white/20 hover:bg-white/[0.07]',
                    ].join(' ')}
                  >
                    <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 border border-white/10 group-hover:border-purple-500/50 transition-colors">
                      <Plus size={24} className="text-purple-400" />
                    </div>
                    <span className="text-white text-sm font-bold uppercase tracking-widest text-center">Create Your Own<br/>Custom Avatar</span>
                  </motion.button>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Custom Prompt Box */}
          <AnimatePresence>
            {showCustomInput && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="mt-8 p-6 rounded-3xl bg-white/5 border border-purple-500/20 backdrop-blur-xl max-w-2xl mx-auto"
              >
                <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                  <Sparkles size={16} className="text-purple-400" />
                  Describe Your Vision
                </h3>
                <textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="e.g. A young energetic man in a tech office setting, wearing a sleek black hoodie..."
                  className="w-full h-32 bg-black/40 border border-white/10 rounded-2xl p-4 text-white text-sm focus:outline-none focus:border-purple-500/50 transition-all placeholder-white/20"
                />
                <div className="mt-4 flex justify-end">
                  <button 
                    className="px-8 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-blue-500 text-white font-bold text-xs uppercase tracking-[0.2em] shadow-lg hover:scale-105 active:scale-95 transition-all"
                    onClick={() => console.log('Generate Custom:', customPrompt)}
                  >
                    Generate Preview
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* ── Navigation ── */}
        <div className="mt-20 max-w-[100%] mx-auto pt-10 border-t border-white/[0.03]">
          {saveError && (
            <p className="text-red-400 text-[11px] text-center mb-4 tracking-wide">{saveError}</p>
          )}
          <div className="flex justify-between items-center">
            <button onClick={() => navigate('/product-details')} className="text-white/20 hover:text-white transition-all text-xs font-light tracking-[0.2em] flex items-center gap-3 uppercase">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
              BACK
            </button>
            {isLocked ? (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-bold uppercase tracking-widest">
                <Lock size={13} />
                Avatar Locked
              </div>
            ) : (
              <button
                onClick={handleContinue}
                disabled={!selectedAvatar || isLoading || isSaving}
                className={`group flex items-center gap-4 transition-all font-light tracking-[0.2em] text-xs uppercase ${selectedAvatar && !isLoading && !isSaving ? 'text-white/60 hover:text-white cursor-pointer' : 'text-white/10 cursor-not-allowed'}`}
              >
                {isSaving ? 'SAVING...' : 'CONTINUE'}
                <div className={`w-8 h-px transition-all ${selectedAvatar && !isLoading && !isSaving ? 'bg-white/10 group-hover:w-12 group-hover:bg-white/40' : 'bg-white/5'}`} />
              </button>
            )}
          </div>
        </div>

      </div>
    </WorkflowLayout>
  )
}

// ── Avatar Card Component ────────────────────────────────────────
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
          : 'hover:border-white/20 hover:bg-white/[0.07]',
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
        className="absolute inset-0 w-full h-full object-contain bg-black"
      />
    </motion.button>
  )
}
