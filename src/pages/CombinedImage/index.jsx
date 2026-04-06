import React, { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, RefreshCw, X, Lock } from 'lucide-react'
import WorkflowLayout from '../../components/layout/WorkflowLayout'
import { useAdaura } from '../../context/AdauraContext'
import { generateAdImage, fetchProduct } from '../../services/api'

export default function CombinedImage() {
  const navigate = useNavigate()
  const { productId, setCompositionData, selectedAvatar, setSelectedAvatar } = useAdaura()
  const [phase, setPhase] = useState('idle') // 'idle' | 'loading' | 'done'
  const [imgSrc, setImgSrc] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [isLocked, setIsLocked] = useState(false)

  const LOCKED_STATUSES = ['video_generating', 'videos_generated', 'video_merged', 'exported']

  // ── Hydrate from backend when resuming a project ──
  useEffect(() => {
    if (!productId) return
    fetchProduct(productId)
      .then((product) => {
        // Restore generated image
        if (product.generated_image) {
          setImgSrc(product.generated_image)
          setCompositionData({ composedImageUrl: product.generated_image })
          setPhase('done')
        }
        // Restore avatar if context was lost (e.g. page refresh)
        if (!selectedAvatar && product.avatar_image_url) {
          setSelectedAvatar({ imageUrl: product.avatar_image_url })
        } else if (!selectedAvatar && product.avatar_image) {
          setSelectedAvatar({ imageUrl: product.avatar_image })
        }
        // Restore persisted regeneration flag so limit survives refreshes
        const usedRegen = product.used_regeneration || {}
        if (usedRegen.compose) {
          setRegenerated(true)
        }
        // Lock if videos have already been generated
        if (LOCKED_STATUSES.includes(product.status)) setIsLocked(true)
      })
      .catch((err) => console.warn('[CombinedImage] Could not restore product state:', err))
  }, [productId])
  
  // ── REGENERATION STATES ──
  const [regenerated, setRegenerated] = useState(false)
  const [showLimitAlert, setShowLimitAlert] = useState(false)
  const [confirmRegen, setConfirmRegen] = useState(false)

  const handleGenerate = () => {
    if (phase === 'loading') return
    
    // If already regenerated once, show limit alert
    if (regenerated) {
      setShowLimitAlert(true)
      setTimeout(() => setShowLimitAlert(false), 3000)
      return
    }

    // If image already exists, show confirmation before regenerating
    if (phase === 'done') {
      setConfirmRegen(true)
    } else {
      proceedToGeneration()
    }
  }

  const proceedToGeneration = async () => {
    setConfirmRegen(false)
    setPhase('loading')
    setImgSrc(null)
    setErrorMsg('')
    const wasAlreadyDone = phase === 'done'
    try {
      const { composedImageUrl } = await generateAdImage(productId)
      setCompositionData({ composedImageUrl })
      setImgSrc(composedImageUrl)
      setPhase('done')
      if (wasAlreadyDone) {
        setRegenerated(true)
      }
    } catch (err) {
      console.error('[CombinedImage] generateAdImage failed:', err)
      // If the backend rejected due to regen limit, lock the UI permanently
      if (err.message?.toLowerCase().includes('regeneration limit')) {
        setRegenerated(true)
        setPhase('done')
        return
      }
      setErrorMsg(err.message || 'Image generation failed. Please try again.')
      setPhase('idle')
    }
  }

  return (
    <WorkflowLayout
      currentStep={3}
      stepName="Compose"
      title={<>Compose Your <span className="bg-gradient-to-r from-purple-400 via-pink-500 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">Visuals</span></>}
      subtitle="Merge your product and avatar into a professional, cinematic visual for your ad."
      onStepClick={(to) => { if (to && to !== '/compose') navigate(to) }}
    >
      <div className="max-w-5xl mx-auto relative pb-20">
        
        {/* ── Limit Alert (Matching Preview Page) ── */}
        <AnimatePresence>
          {showLimitAlert && (
            <motion.div 
              initial={{ opacity: 0, y: -40, x: '-50%' }}
              animate={{ opacity: 1, y: 0, x: '-50%' }}
              exit={{ opacity: 0, y: -40, x: '-50%' }}
              className="fixed top-8 left-1/2 -translate-x-1/2 z-[300] px-8 py-5 rounded-[2rem] bg-orange-500/10 border border-orange-500/20 backdrop-blur-2xl flex items-center gap-6 shadow-[0_20px_50px_rgba(0,0,0,0.5),0_0_30px_rgba(249,115,22,0.1)] min-w-[380px]"
            >
              <div className="w-10 h-10 rounded-full bg-orange-500/20 flex items-center justify-center border border-orange-500/30">
                <AlertCircle className="text-orange-400" size={20} />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-white text-[11px] font-black uppercase tracking-[0.3em]">Usage Limit Reached</span>
                <span className="text-orange-200/40 text-[9px] font-bold uppercase tracking-[0.2em]">One-time regeneration limit applied</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col lg:flex-row justify-center items-start gap-12 lg:gap-20">

          {/* ── Left Sidebar: Studio Config ── */}
          <div className="w-full lg:w-[320px] flex flex-col gap-8 pt-4">
            <div className="space-y-10">
              <div>
                <h2 className="text-white text-2xl font-light tracking-tight mb-3">Configuration</h2>
                <div className="h-px w-10 bg-white/20" />
              </div>

              <div className="space-y-8">
                <div>
                  <label className="text-white/30 text-[10px] uppercase tracking-[0.3em] font-medium mb-4 block">Selected Model</label>
                  <div className="group cursor-pointer max-w-[170px]">
                    <div className="relative w-full aspect-[4/5] rounded-[2rem] border border-white/5 bg-gradient-to-b from-white/[0.03] to-transparent flex flex-col items-center justify-center overflow-hidden transition-all duration-500 group-hover:border-purple-500/30 group-hover:shadow-[0_0_30px_rgba(168,85,247,0.15)]">
                      {selectedAvatar?.imageUrl ? (
                        <>
                          {/* Background blurred layers for filling space */}
                          <div className="absolute inset-0 z-0">
                            <img
                              src={selectedAvatar.imageUrl}
                              alt=""
                              className="w-full h-full object-cover scale-150 blur-2xl opacity-40 shrink-0"
                            />
                            <div className="absolute inset-0 bg-black/40" />
                          </div>

                          {/* Image container with glow */}
                          <div className="relative z-10 w-full h-full flex items-center justify-center p-4">
                            <img
                              src={selectedAvatar.imageUrl}
                              alt="Selected avatar"
                              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl transition-transform duration-700 group-hover:scale-110"
                            />
                          </div>

                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent z-20" />

                          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/10 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-y-2 group-hover:translate-y-0">
                            <span className="text-[8px] text-white/90 uppercase tracking-[0.2em] font-medium whitespace-nowrap">Active Model</span>
                          </div>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center border border-white/5 group-hover:border-white/10 transition-colors">
                            <AlertCircle size={16} className="text-white/20" />
                          </div>
                          <span className="text-white/20 text-[9px] font-medium uppercase tracking-[0.2em]">Select Model</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <h3 className="text-white/50 text-[11px] font-light mb-2 tracking-[0.1em] uppercase">Atmosphere</h3>
                  <p className="text-white/20 text-[11px] leading-relaxed font-light">
                    Premium studio lighting optimized for social commerce visuals. 4K Generative AI Output.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-4">
                {isLocked ? (
                  <div className="w-full py-4 px-5 rounded-xl flex items-center gap-3 bg-amber-500/10 border border-amber-500/30 text-amber-400">
                    <Lock size={15} className="flex-shrink-0" />
                    <div>
                      <p className="text-[11px] font-black uppercase tracking-[0.15em]">Visual Locked</p>
                      <p className="text-amber-400/60 text-[9px] mt-0.5">Videos already generated. Start a new project to change visuals.</p>
                    </div>
                  </div>
                ) : regenerated ? (
                  <div className="w-full py-4 px-5 rounded-xl flex items-center gap-3 bg-amber-500/10 border border-amber-500/30 text-amber-400">
                    <Lock size={15} className="flex-shrink-0" />
                    <div>
                      <p className="text-[11px] font-black uppercase tracking-[0.15em]">Regeneration Limit Reached</p>
                      <p className="text-amber-400/60 text-[9px] mt-0.5">You can only regenerate the visual once per project.</p>
                    </div>
                  </div>
                ) : phase === 'done' ? (
                  <motion.button
                    onClick={() => navigate('/script')}
                    className="w-full py-4 rounded-xl font-medium tracking-widest transition-all overflow-hidden relative shadow-lg"
                    style={{ background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: 'white' }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span className="relative z-10 text-[13px] uppercase font-bold">Continue to Script →</span>
                  </motion.button>
                ) : (
                  <motion.button
                    onClick={handleGenerate}
                    disabled={phase === 'loading'}
                    className="w-full py-4 rounded-xl font-medium tracking-widest transition-all overflow-hidden relative shadow-lg"
                    style={{
                      background: phase === 'loading' ? 'rgba(255,255,255,0.03)' : 'white',
                      color: phase === 'loading' ? 'rgba(255,255,255,0.1)' : 'black',
                    }}
                    whileHover={phase !== 'loading' ? { y: -2 } : {}}
                    whileTap={phase !== 'loading' ? { scale: 0.98 } : {}}
                  >
                    <span className="relative z-10 text-[13px] uppercase font-bold">{phase === 'loading' ? 'Processing...' : 'Generate Visual'}</span>
                  </motion.button>
                )}
                {errorMsg && (
                  <p className="text-red-400 text-[10px] text-center leading-relaxed tracking-wide px-2">{errorMsg}</p>
                )}
                <button
                  onClick={() => navigate('/gender')}
                  disabled={isLocked}
                  className="w-full py-3 rounded-xl font-medium text-white/30 hover:text-white hover:bg-white/5 transition-all text-xs tracking-[0.2em] uppercase disabled:pointer-events-none disabled:opacity-30"
                >
                  Change Profile
                </button>
              </div>
            </div>
          </div>

          {/* ── Right Panel: Floating Preview ── */}
          <div className="flex-1 flex justify-center lg:justify-start max-w-[400px]">
            <div className="relative w-full">
              
              {/* Floating Refresh Button */}
              <AnimatePresence>
                {phase === 'done' && !isLocked && !regenerated && (
                  <motion.button
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    onClick={handleGenerate}
                    className="absolute top-5 right-5 z-[50] p-3.5 rounded-full bg-black/60 backdrop-blur-xl border border-white/10 text-white/30 hover:text-white transition-all shadow-2xl"
                  >
                    <RefreshCw size={14} className={phase === 'loading' ? 'animate-spin' : ''} />
                  </motion.button>
                )}
              </AnimatePresence>

              {/* Ultra-minimal floating frame */}
              <div 
                className="aspect-[9/16] w-full rounded-[2.8rem] border border-white/10 relative shadow-[0_40px_100px_-20px_rgba(0,0,0,0.8)] transition-all duration-700 bg-black/40"
                style={{ isolation: 'isolate', overflow: 'hidden' }}
              >
                <div className="absolute inset-0 z-30 pointer-events-none bg-gradient-to-tr from-white/[0.02] via-transparent to-transparent" />

                <AnimatePresence>
                  {phase === 'idle' && (
                    <motion.div
                      key="idle"
                      className="absolute inset-0 flex flex-col items-center justify-center p-12 text-center z-10"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                    >
                      <div className="w-12 h-12 rounded-full border border-white/5 flex items-center justify-center mb-8 opacity-10">
                        <div className="w-4 h-4 bg-white rounded-sm opacity-50" />
                      </div>
                      <p className="text-white/10 text-[10px] font-light tracking-[0.3em] uppercase leading-relaxed">
                        Visual Canvas<br/>Ready
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence>
                  {phase === 'loading' && (
                    <motion.div
                      key="loading"
                      className="absolute inset-0 z-40 bg-black/60 flex flex-col items-center justify-center"
                      style={{ backdropFilter: 'blur(40px)', WebkitBackdropFilter: 'blur(40px)' }}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                    >
                       <div className="w-[120px] h-px bg-white/10 relative overflow-hidden">
                          <motion.div 
                            className="absolute top-0 left-0 w-full h-full bg-white/40"
                            animate={{ x: ['-100%', '100%'] }}
                            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                          />
                       </div>
                       <motion.span 
                         className="mt-6 text-[8px] text-white/20 tracking-[0.6em] uppercase font-bold"
                         animate={{ opacity: [0.3, 0.7, 0.3] }}
                         transition={{ duration: 2, repeat: Infinity }}
                       >
                         Synthesizing
                       </motion.span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence>
                  {phase === 'done' && imgSrc && (
                    <motion.div
                      key="image"
                      className="absolute inset-0 z-20"
                      initial={{ opacity: 0, filter: 'blur(20px)' }}
                      animate={{ opacity: 1, filter: 'blur(0px)' }}
                      transition={{ duration: 1.5 }}
                    >
                      <img src={imgSrc} alt="Master" className="w-full h-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/60 to-transparent" />
                      
                      <motion.div 
                        className="absolute bottom-10 left-8 flex items-center gap-3"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 1.2 }}
                      >
                        <div className="w-1.5 h-1.5 bg-white/40 rounded-full" />
                        <span className="text-[9px] text-white/30 tracking-[0.3em] uppercase font-light">Studio Master Visual</span>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="absolute -bottom-8 left-0 right-0 flex justify-center">
                 <span className="text-white/5 text-[8px] tracking-[0.4em] uppercase">9:16 Cinematic Output</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Navigation ── */}
        <div className="mt-20 flex justify-between items-center max-w-[100%] mx-auto pt-10 border-t border-white/[0.03]">
          <button onClick={() => navigate('/avatar')} className="text-white/20 hover:text-white transition-all text-xs font-light tracking-[0.2em] flex items-center gap-3 uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            BACK
          </button>
          <button
            onClick={() => navigate('/script')}
            className="group flex items-center gap-4 text-white/60 hover:text-white transition-all font-light tracking-[0.2em] text-xs uppercase"
          >
            CONTINUE
            <div className="w-8 h-px bg-white/10 group-hover:w-12 transition-all" />
          </button>
        </div>
      </div>

      {/* ── Confirmation Modal (Matching Preview Page) ── */}
      <AnimatePresence>
        {confirmRegen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xl">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="w-full max-w-md rounded-[2.5rem] border border-white/10 bg-[#0f172a] p-10 shadow-[0_40px_100px_rgba(0,0,0,0.8)] relative overflow-hidden"
            >
              <div className="absolute -top-20 -right-20 w-40 h-40 bg-purple-500/10 blur-[80px] rounded-full" />
              
              <button 
                onClick={() => setConfirmRegen(false)}
                className="absolute top-6 right-6 text-white/20 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>

              <div className="flex flex-col items-center text-center space-y-8">
                <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/20 rounded-3xl flex items-center justify-center shadow-inner">
                  <AlertCircle size={28} className="text-amber-400" />
                </div>
                
                <div className="space-y-4">
                  <h3 className="text-white font-black text-xl uppercase tracking-tight">Regenerate Visual</h3>
                  <p className="text-white/40 text-xs uppercase tracking-widest leading-loose max-w-[280px]">
                    You can only regenerate this visual <span className="text-amber-400 font-black">one time</span>.<br/>Are you ready to proceed?
                  </p>
                </div>

                <div className="flex flex-col w-full gap-3">
                  <button 
                    onClick={proceedToGeneration}
                    className="w-full py-5 rounded-2xl bg-white text-black font-black text-[10px] uppercase tracking-[0.2em] shadow-xl hover:bg-purple-500 hover:text-white transition-all active:scale-95"
                  >
                    Yes, Compose Again
                  </button>
                  <button 
                    onClick={() => setConfirmRegen(false)}
                    className="w-full py-4 text-white/30 hover:text-white transition-colors text-[9px] font-bold uppercase tracking-widest"
                  >
                    Cancel Request
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </WorkflowLayout>
  )
}

