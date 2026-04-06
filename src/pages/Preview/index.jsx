import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { RefreshCw, ChevronRight, AlertCircle, Loader2, CheckCircle2, X } from 'lucide-react'
import { useAdaura } from '../../context/AdauraContext'
import WorkflowLayout from '../../components/layout/WorkflowLayout'
import { regenerateClip, getVideoStatus, fetchProduct } from '../../services/api'

export default function Preview() {
  const navigate = useNavigate()
  const { productId, selectedScript, setSelectedScript, selectedVariation, videoClips, setVideoClips } = useAdaura()

  const [clips, setClips] = useState({ hook: null, body: null, cta: null })
  // 'loading' = generating, 'ready' = loaded, 'error'/'rai_filtered' = failed
  const [clipStatus, setClipStatus] = useState({ hook: 'loading', body: 'loading', cta: 'loading' })
  const [regenState, setRegenState] = useState({ hook: 'idle', body: 'idle', cta: 'idle' }) // 'idle'|'loading'|'done'|'limit'|'error'
  const [regenErrors, setRegenErrors] = useState({ hook: '', body: '', cta: '' })
  const [confirmRegen, setConfirmRegen] = useState(null) // sceneKey | null
  const [showLimitAlert, setShowLimitAlert] = useState(false)
  const [limitAlertMsg, setLimitAlertMsg] = useState('')
  const pollRef = useRef(null)
  const initPollRef = useRef(null)
  const videoRefs = useRef({ hook: null, body: null, cta: null })

  const handleVideoPlay = (playingKey) => {
    Object.entries(videoRefs.current).forEach(([key, el]) => {
      if (key !== playingKey && el && !el.paused) el.pause()
    })
  }

  const script = selectedScript || {}
  const parts = [
    { key: 'hook', label: 'Hook Segment',  duration: script.hook?.duration || '8s', text: script.hook?.text || script.hook || '—' },
    { key: 'body', label: 'Body Content',  duration: script.body?.duration || '8s', text: script.body?.text || script.body || '—' },
    { key: 'cta',  label: 'Closing CTA',   duration: script.cta?.duration  || '8s', text: script.cta?.text  || script.cta  || '—' },
  ]

  useEffect(() => () => {
    clearInterval(pollRef.current)
    clearInterval(initPollRef.current)
  }, [])

  // On mount: load clips if ready, otherwise poll until all are done
  useEffect(() => {
    if (!productId) return

    // If selectedScript is missing (e.g. page refresh), recover it from the product
    const ensureScript = async () => {
      if (!selectedScript) {
        try {
          const p = await fetchProduct(productId)
          // Only auto-redirect if navigating here fresh (no back-navigation context).
          // We no longer force-redirect for video_merged/exported so the user can
          // navigate back from Export to review their clips.
          const scripts = p.video_scripts || []
          const variation = selectedVariation || 1
          const v = scripts.find(s => s.variation === variation) || scripts[0]
          if (v) {
            setSelectedScript({
              title: `Script Variation ${v.variation}`,
              tone: v.tone,
              hook: { label: 'Hook', duration: '5 sec', words: `~${v.hook_word_count} words`, text: v.hook },
              body: { label: 'Body', duration: '7 sec', words: `~${v.body_word_count} words`, text: v.body },
              cta:  { label: 'CTA',  duration: '6 sec', words: `~${v.cta_word_count}  words`, text: v.cta  },
            })
          }
        } catch (e) { /* non-blocking */ }
      }
    }
    ensureScript()

    // Sync regen-limit state from DB on every mount so buttons reflect reality immediately
    const syncRegenLimits = async () => {
      try {
        const p = await fetchProduct(productId)
        const usedRaw = p.used_regeneration || {}
        const usedClips = Array.isArray(usedRaw) ? usedRaw : (usedRaw.clips || [])
        if (usedClips.length) {
          setRegenState(prev => {
            const next = { ...prev }
            usedClips.forEach(k => { if (k in next) next[k] = 'limit' })
            return next
          })
        }
      } catch (e) { /* non-blocking */ }
    }
    syncRegenLimits()

    // If all 3 already in context, mark ready immediately
    if (videoClips?.hook && videoClips?.body && videoClips?.cta) {
      setClips(videoClips)
      setClipStatus({ hook: 'ready', body: 'ready', cta: 'ready' })
      return
    }

    // Poll video-status — each clip may arrive at different times
    startInitialPoll()
  }, [productId])

  const startInitialPoll = () => {
    let count = 0
    clearInterval(initPollRef.current)
    initPollRef.current = setInterval(async () => {
      count++
      if (count > 100) {
        clearInterval(initPollRef.current)
        // Timeout — mark any still-loading clips as errored
        setClipStatus(prev => {
          const next = { ...prev }
          for (const k of ['hook', 'body', 'cta']) {
            if (next[k] === 'loading') next[k] = 'error'
          }
          return next
        })
        return
      }
      try {
        const statusData = await getVideoStatus(productId)
        const sc = statusData.clips || {}
        setClipStatus(prev => {
          const next = { ...prev }
          for (const k of ['hook', 'body', 'cta']) {
            if (prev[k] === 'loading') {
              if (sc[k]?.status === 'ready') next[k] = 'ready'
              else if (sc[k]?.status === 'error') next[k] = 'error'
              else if (sc[k]?.status === 'rai_filtered') next[k] = 'rai_filtered'
            }
          }
          return next
        })
        setClips(prev => {
          const next = { ...prev }
          for (const k of ['hook', 'body', 'cta']) {
            if (!next[k] && sc[k]?.status === 'ready' && sc[k]?.video_url) next[k] = sc[k].video_url
          }
          return next
        })
        if (statusData.overall === 'complete') {
          clearInterval(initPollRef.current)
          const finalUrls = {
            hook: sc.hook?.video_url || null,
            body: sc.body?.video_url || null,
            cta:  sc.cta?.video_url  || null,
          }
          setClips(finalUrls)
          setVideoClips(finalUrls)
          setClipStatus({ hook: 'ready', body: 'ready', cta: 'ready' })
        }
      } catch (e) { /* transient */ }
    }, 3000)
  }

  const startRegenPoll = (sceneKey) => {
    clearInterval(pollRef.current)
    let count = 0
    pollRef.current = setInterval(async () => {
      count++
      if (count > 100) { clearInterval(pollRef.current); setRegenState(p => ({ ...p, [sceneKey]: 'error' })); return }
      try {
        const statusData = await getVideoStatus(productId)
        const clipData = statusData.clips?.[sceneKey]
        if (clipData?.status === 'ready' && clipData?.video_url) {
          clearInterval(pollRef.current)
          const updated = { ...clips, [sceneKey]: clipData.video_url }
          setClips(updated)
          setVideoClips(updated)
          setRegenState(p => ({ ...p, [sceneKey]: 'done' }))        } else if (clipData?.status === 'error' || clipData?.status === 'rai_filtered') {
          clearInterval(pollRef.current)
          setRegenState(p => ({ ...p, [sceneKey]: 'error' }))
          setRegenErrors(p => ({ ...p, [sceneKey]: clipData.status === 'rai_filtered' ? 'Content filtered by safety policy.' : 'Clip generation failed.' }))
        }
      } catch (e) { /* transient */ }
    }, 3000)
  }

  const handleRegenConfirm = async () => {
    const sceneKey = confirmRegen
    setConfirmRegen(null)
    setRegenState(p => ({ ...p, [sceneKey]: 'loading' }))
    setRegenErrors(p => ({ ...p, [sceneKey]: '' }))
    try {
      await regenerateClip(productId, sceneKey)
      startRegenPoll(sceneKey)
    } catch (err) {
      if (err.message?.startsWith('LIMIT_REACHED:')) {
        setRegenState(p => ({ ...p, [sceneKey]: 'limit' }))
        setLimitAlertMsg(err.message.slice('LIMIT_REACHED:'.length))
        setShowLimitAlert(true)
        setTimeout(() => setShowLimitAlert(false), 4000)
      } else {
        setRegenState(p => ({ ...p, [sceneKey]: 'error' }))
        setRegenErrors(p => ({ ...p, [sceneKey]: err.message || 'Regeneration failed.' }))
      }
    }
  }

  const openRegen = (key) => {
    if (regenState[key] === 'limit' || regenState[key] === 'done') {
      setLimitAlertMsg('This clip has already been regenerated once.')
      setShowLimitAlert(true)
      setTimeout(() => setShowLimitAlert(false), 3000)
      return
    }
    setConfirmRegen(key)
  }

  return (
    <WorkflowLayout
      currentStep={6}
      stepName="Preview"
      title={<>Review Your <span className="bg-gradient-to-r from-purple-400 via-pink-500 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">Cinematic Result</span></>}
      subtitle="Preview your AI-generated video clips. Each clip can be regenerated once."
      onStepClick={(to) => { if (to && to !== '/preview') navigate(to) }}
    >
      <div className="relative pb-28 max-w-7xl mx-auto">

        {/* Limit Toast */}
        <AnimatePresence>
          {showLimitAlert && (
            <motion.div
              initial={{ opacity: 0, y: -20, x: '-50%' }}
              animate={{ opacity: 1, y: 0, x: '-50%' }}
              exit={{ opacity: 0, y: -20, x: '-50%' }}
              className="fixed top-24 left-1/2 -translate-x-1/2 z-[100] px-6 py-4 rounded-2xl bg-orange-500/10 border border-orange-500/20 backdrop-blur-xl flex items-center gap-4 shadow-2xl min-w-[320px]"
            >
              <AlertCircle className="text-orange-400 flex-shrink-0" size={18} />
              <div>
                <span className="text-white text-xs font-black uppercase tracking-[0.2em] block">Usage Limit Reached</span>
                <span className="text-orange-200/60 text-[10px] block mt-0.5">{limitAlertMsg}</span>
              </div>
              <button onClick={() => setShowLimitAlert(false)} className="ml-auto text-white/20 hover:text-white/60"><X size={14} /></button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {parts.map((part) => {
              const clipUrl = clips[part.key]
              const cStatus = clipStatus[part.key]  // 'loading'|'ready'|'error'|'rai_filtered'
              const rState = regenState[part.key]
              const rError = regenErrors[part.key]
              const isClipLoading = cStatus === 'loading' || rState === 'loading'
              const isDone = rState === 'done'
              const isLimit = rState === 'limit'
              const isClipError = cStatus === 'error' || cStatus === 'rai_filtered'
              return (
                <div key={part.key} className="group relative space-y-4">
                  <div className="flex items-center justify-between px-2">
                    <h3 className="text-white text-[10px] font-bold uppercase tracking-[0.4em] opacity-30">{part.label}</h3>
                    <span className="text-purple-400/40 text-[9px] font-black tracking-widest">{part.duration}</span>
                  </div>

                  <div className="relative aspect-[9/16] rounded-[2rem] border border-white/10 bg-[#0d0c1b] overflow-hidden shadow-2xl ring-1 ring-white/5">
                    {/* Regen button — hidden while clip is still loading */}
                    {!isClipLoading && (
                      <button
                        onClick={() => openRegen(part.key)}
                        title={isLimit || isDone ? 'Limit reached' : 'Regenerate this clip'}
                        className={[
                          'absolute top-4 right-4 z-40 p-3 rounded-full backdrop-blur-xl border transition-all duration-500 shadow-xl',
                          isLimit || isDone ? 'bg-white/5 border-white/5 text-white/10 cursor-not-allowed'
                                           : 'bg-black/60 border-white/10 text-white/40 hover:text-white hover:border-white/20 hover:rotate-180',
                        ].join(' ')}
                      >
                        <RefreshCw size={16} />
                      </button>
                    )}

                    {/* Video or placeholder */}
                    <AnimatePresence mode="wait">
                      {isClipLoading ? (
                        <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                          className="absolute inset-0 z-30 bg-[#020617]/80 backdrop-blur-2xl flex flex-col items-center justify-center gap-6"
                        >
                          <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 4, ease: 'linear' }}
                            className="w-20 h-20 rounded-full border-t border-r border-purple-500/20"
                          />
                          <div className="absolute flex items-center justify-center inset-0">
                            <Loader2 className="w-6 h-6 text-purple-500 animate-spin" />
                          </div>
                          <span className="text-purple-400 font-bold tracking-[0.5em] uppercase text-[8px] animate-pulse mt-12">
                            {rState === 'loading' ? 'Synthesizing...' : 'Rendering...'}
                          </span>
                        </motion.div>
                      ) : isClipError ? (
                        <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                          className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-red-400/60"
                        >
                          <AlertCircle size={24} />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-center px-4">
                            {cStatus === 'rai_filtered' ? 'Filtered by safety policy' : 'Generation failed'}
                          </span>
                        </motion.div>
                      ) : clipUrl ? (
                        <motion.video
                          key={`video-${part.key}-${isDone ? 'regen' : 'orig'}`}
                          ref={(el) => { videoRefs.current[part.key] = el }}
                          initial={{ filter: 'blur(20px)', opacity: 0 }}
                          animate={{ filter: 'blur(0px)', opacity: 1 }}
                          transition={{ duration: 1.2, ease: 'circOut' }}
                          src={clipUrl}
                          className="w-full h-full object-cover"
                          controls
                          loop
                          preload="metadata"
                          playsInline
                          onPlay={() => handleVideoPlay(part.key)}
                        />
                      ) : (
                        <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                          className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/10"
                        >
                          <span className="text-[10px] font-bold uppercase tracking-widest">No clip available</span>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Done badge */}
                    {isDone && (
                      <div className="absolute bottom-4 left-4 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-[9px] font-black uppercase tracking-widest z-40">
                        <CheckCircle2 size={11} /> Regenerated
                      </div>
                    )}
                  </div>

                  {/* Script text beneath */}
                  <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 backdrop-blur-md">
                    <p className="text-white/50 text-[10px] leading-relaxed font-bold uppercase tracking-widest text-center italic transition-all group-hover:text-white/80">
                      "{part.text}"
                    </p>
                  </div>

                  {/* Per-clip error */}
                  {rError && (
                    <p className="text-red-400 text-[10px] text-center px-2">{rError}</p>
                  )}
                </div>
              )
            })}
          </div>

        {/* Navigation */}
        <div className="mt-20 flex justify-between items-center pt-10 border-t border-white/[0.03]">
          <button onClick={() => navigate('/video-gen')} className="text-white/20 hover:text-white transition-all text-xs font-light tracking-[0.2em] flex items-center gap-3 uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            BACK
          </button>
          <button
            onClick={() => navigate('/export')}
            className="group flex items-center gap-4 text-white/60 hover:text-white transition-all font-light tracking-[0.2em] text-xs uppercase"
          >
            CONTINUE
            <div className="w-8 h-px bg-white/10 group-hover:w-12 group-hover:bg-white/40 transition-all" />
          </button>
        </div>
      </div>

      {/* Confirm regen modal */}
      <AnimatePresence>
        {confirmRegen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0d0c1b] border border-white/10 rounded-[2.5rem] p-10 max-w-sm w-full shadow-2xl text-center space-y-6"
            >
              <div className="w-14 h-14 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center mx-auto">
                <RefreshCw size={20} className="text-orange-400" />
              </div>
              <div>
                <h3 className="text-white font-bold text-lg">Regenerate {confirmRegen?.toUpperCase()} Clip?</h3>
                <p className="text-white/40 text-sm mt-2">This uses your one-time regeneration for this clip and cannot be undone.</p>
              </div>
              <div className="flex gap-4">
                <button onClick={() => setConfirmRegen(null)} className="flex-1 py-4 rounded-2xl border border-white/10 text-white/40 hover:text-white hover:border-white/20 transition-all text-sm font-bold uppercase tracking-widest">
                  Cancel
                </button>
                <button onClick={handleRegenConfirm} className="flex-1 py-4 rounded-2xl bg-orange-500/20 border border-orange-500/30 text-orange-400 hover:bg-orange-500/30 transition-all text-sm font-bold uppercase tracking-widest">
                  Regenerate
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </WorkflowLayout>
  )
}




