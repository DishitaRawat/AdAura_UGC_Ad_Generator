import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Clock,
  Megaphone,
  RefreshCcw,
  Anchor,
  Mic,
  Clapperboard,
  Loader2,
  Lock,
} from 'lucide-react'
import WorkflowLayout from '../../components/layout/WorkflowLayout'
import { useAdaura } from '../../context/AdauraContext'
import {
  generateScripts,
  generateVeo3Prompts,
  generateVideos,
  fetchProduct,
} from '../../services/api'

const SCENE_META = [
  { key: 'hook', label: 'Hook Scene', icon: Anchor,    themeColor: 'text-amber-400',   themeBg: 'bg-amber-500/10',   themeBorder: 'border-amber-500/20'   },
  { key: 'body', label: 'Body Scene', icon: Mic,       themeColor: 'text-blue-400',    themeBg: 'bg-blue-500/10',    themeBorder: 'border-blue-500/20'    },
  { key: 'cta',  label: 'CTA Scene',  icon: Megaphone, themeColor: 'text-emerald-400', themeBg: 'bg-emerald-500/10', themeBorder: 'border-emerald-500/20' },
]

export default function VideoGeneration() {
  const navigate = useNavigate()
  const { productId, selectedScript, setSelectedScript, setSelectedVariation, selectedVariation } = useAdaura()

  const [stage, setStage] = useState('idle')   // 'idle'|'prompts'|'submitting'|'error'|'done'
  const [stageMsg, setStageMsg] = useState('')
  const [error, setError] = useState('')
  const [isRegenScript, setIsRegenScript] = useState(false)
  const [regenScriptError, setRegenScriptError] = useState('')
  const [isLocked, setIsLocked] = useState(false)

  const LOCKED_STATUSES = ['video_generating', 'videos_generated', 'video_merged', 'exported']

  const scenes = selectedScript ? [
    { ...selectedScript.hook, key: 'hook', icon: Anchor,    themeColor: 'text-amber-400',   themeBg: 'bg-amber-500/10',   themeBorder: 'border-amber-500/20'   },
    { ...selectedScript.body, key: 'body', icon: Mic,       themeColor: 'text-blue-400',    themeBg: 'bg-blue-500/10',    themeBorder: 'border-blue-500/20'    },
    { ...selectedScript.cta,  key: 'cta',  icon: Megaphone, themeColor: 'text-emerald-400', themeBg: 'bg-emerald-500/10', themeBorder: 'border-emerald-500/20' },
  ] : SCENE_META.map(m => ({ ...m, text: '—', duration: '8s' }))

  useEffect(() => () => {}, [])

  // On mount: if videos are actively generating, redirect to preview (polling page).
  // If already done, stay on storyboard (user may want to review script) but hide generate button.
  // Also restore selectedScript from DB if context was cleared (e.g. page reload / resume from dashboard).
  useEffect(() => {
    if (!productId) return
    fetchProduct(productId).then(p => {
      if (p.status === 'video_generating') {
        navigate('/preview', { replace: true })
      } else if (p.status === 'videos_generated' || p.status === 'video_merged' || p.status === 'exported') {
        setStage('done')
      }
      if (LOCKED_STATUSES.includes(p.status)) setIsLocked(true)
      // Restore script from DB if context lost (resume / refresh)
      if (!selectedScript && p.video_scripts?.length > 0) {
        const variation = selectedVariation || 1
        const v = p.video_scripts.find(s => s.variation === variation) || p.video_scripts[0]
        if (v) {
          const scriptData = {
            title: `Script Variation ${v.variation}`,
            tone: v.tone,
            hook: { label: 'Hook', duration: '5 sec', words: `~${v.hook_word_count} words`, text: v.hook, icon: 'Anchor' },
            body: { label: 'Body', duration: '7 sec', words: `~${v.body_word_count} words`, text: v.body, icon: 'Mic' },
            cta:  { label: 'CTA',  duration: '6 sec', words: `~${v.cta_word_count} words`,  text: v.cta,  icon: 'Megaphone' },
          }
          setSelectedScript(scriptData)
          setSelectedVariation(v.variation)
        }
      }
    }).catch(() => {})
  }, [productId])

  const handleGenerateVideos = async () => {
    if (!productId || !selectedScript) return
    setError('')
    try {
      setStage('prompts')
      setStageMsg('Building cinematic scene prompts...')
      await generateVeo3Prompts(productId, selectedVariation || 1)

      setStage('submitting')
      setStageMsg('Submitting video generation jobs...')
      await generateVideos(productId)

      navigate('/preview')
    } catch (err) {
      setStage('error')
      setError(err.message || 'Video generation failed. Please try again.')
    }
  }

  const handleRegenScript = async () => {
    if (!productId || !selectedScript) return
    setIsRegenScript(true)
    setRegenScriptError('')
    try {
      const tone = selectedScript?.tone || 'relatable'
      const scripts = await generateScripts(productId, tone)
      if (scripts && scripts.length > 0) {
        const v = scripts[0]
        const scriptData = {
          title: `Script Variation ${v.variation}`,
          tone: v.tone,
          hook: { label: 'Hook', duration: '5 sec', words: `~${v.hook_word_count} words`, text: v.hook, icon: 'Anchor' },
          body: { label: 'Body', duration: '7 sec', words: `~${v.body_word_count} words`, text: v.body, icon: 'Mic' },
          cta:  { label: 'CTA',  duration: '6 sec', words: `~${v.cta_word_count} words`,  text: v.cta,  icon: 'Megaphone' },
        }
        setSelectedScript(scriptData)
        setSelectedVariation(v.variation)
        setStage('idle')
      }
    } catch (err) {
      setRegenScriptError(err.message || 'Script regeneration failed.')
    } finally {
      setIsRegenScript(false)
    }
  }

  const isGenerating = stage === 'prompts' || stage === 'submitting'

  return (
    <WorkflowLayout
      currentStep={5}
      stepName="Storyboard"
      title={<>Visual <span className="bg-gradient-to-r from-purple-400 via-pink-500 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">Storyboard</span></>}
      subtitle="Review your script scenes, then generate your AI video clips."
      onStepClick={(to) => { if (to && to !== '/video-gen') navigate(to) }}
    >
      <div className="relative pb-28">

        {/* Top controls */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-10">
          <div className="flex items-center gap-3">
            {isLocked ? (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-bold uppercase tracking-widest">
                <Lock size={13} />
                Script Locked
              </div>
            ) : (
              <button
                onClick={handleRegenScript}
                disabled={isRegenScript || isGenerating}
                className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/5 border border-white/10 text-white/50 hover:text-white hover:bg-white/10 transition-all text-[11px] font-bold uppercase tracking-widest disabled:opacity-30 group"
              >
                <RefreshCcw size={13} className={`${isRegenScript ? 'animate-spin' : 'group-hover:rotate-180'} transition-transform duration-700`} />
                {isRegenScript ? 'Regenerating...' : 'Regenerate Script'}
              </button>
            )}
            <AnimatePresence>
              {regenScriptError && (
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-red-400 text-[10px]">
                  {regenScriptError}
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {!isGenerating && stage !== 'done' && (
            <button
              onClick={handleGenerateVideos}
              disabled={!selectedScript}
              className="flex items-center gap-3 px-6 py-3 rounded-2xl bg-purple-600/20 border border-purple-500/30 text-purple-300 hover:bg-purple-600/30 transition-all text-[11px] font-black uppercase tracking-widest disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Clapperboard size={14} />
              Generate Videos
            </button>
          )}
          {stage === 'done' && (
            <button
              onClick={() => navigate('/preview')}
              className="flex items-center gap-3 px-6 py-3 rounded-2xl bg-emerald-600/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-black uppercase tracking-widest"
            >
              View Preview
            </button>
          )}
          {isGenerating && (
            <div className="flex items-center gap-3 px-6 py-3 rounded-2xl bg-purple-600/10 border border-purple-500/20 text-purple-400 text-[11px] font-black uppercase tracking-widest">
              <Loader2 size={14} className="animate-spin" />
              {stageMsg}
            </div>
          )}
        </div>

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="mb-8 flex items-center gap-3 p-5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm"
            >
              <AlertCircle size={16} className="flex-shrink-0" />
              <span className="flex-1">{error}</span>
              <button onClick={() => { setError(''); setStage('idle') }} className="text-red-400/60 hover:text-red-400 text-xs underline whitespace-nowrap">Try Again</button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scene cards */}
        <div className="max-w-5xl mx-auto space-y-6">
          {scenes.map((scene, idx) => {
            return (
              <motion.div
                key={scene.key}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.08 }}
                className="group relative flex items-center gap-8 bg-white/[0.02] border border-white/5 p-8 rounded-[2.5rem] hover:bg-white/[0.04] transition-all duration-500 overflow-hidden"
              >
                {/* Glassmorphic shimmer overlay while regenerating script */}
                <AnimatePresence>
                  {isRegenScript && (
                    <motion.div
                      key="shimmer"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.3 }}
                      className="absolute inset-0 z-10 rounded-[2.5rem] overflow-hidden"
                      style={{ backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', background: 'rgba(2,6,23,0.55)' }}
                    >
                      {/* Sweeping gradient streak — Google Labs style */}
                      <motion.div
                        className="absolute inset-0"
                        style={{
                          background: 'linear-gradient(110deg, transparent 25%, rgba(139,92,246,0.08) 45%, rgba(168,85,247,0.15) 50%, rgba(59,130,246,0.08) 55%, transparent 75%)',
                          backgroundSize: '300% 100%',
                        }}
                        animate={{ backgroundPosition: ['120% 0%', '-120% 0%'] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: 'linear', delay: idx * 0.2 }}
                      />
                      {/* Skeleton lines */}
                      <div className="absolute inset-0 flex flex-col justify-center gap-3 px-10 py-8">
                        <div className="h-2.5 w-24 rounded-full bg-white/[0.07]" />
                        <div className="h-4 w-2/3 rounded-full bg-white/[0.06]" />
                        <div className="h-4 w-full rounded-full bg-white/[0.04]" />
                        <div className="h-4 w-4/5 rounded-full bg-white/[0.04]" />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex flex-col items-center gap-1 w-12 flex-shrink-0">
                  <span className="text-[9px] font-black text-white/20 uppercase tracking-widest">Scene</span>
                  <span className={`text-2xl font-black ${scene.themeColor} opacity-40`}>0{idx + 1}</span>
                </div>
                <div className="h-12 w-px bg-white/5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-4 mb-3">
                    <div className={`p-2 rounded-xl border ${scene.themeBg} ${scene.themeBorder} ${scene.themeColor} flex-shrink-0`}>
                      <scene.icon size={16} />
                    </div>
                    <h3 className="text-white font-bold text-sm uppercase tracking-[0.2em]">{scene.label}</h3>
                    <div className="flex items-center gap-2 ml-auto text-white/20 text-[10px] font-bold uppercase tracking-widest flex-shrink-0">
                      <Clock size={12} />
                      {scene.duration || '8s'}
                    </div>
                  </div>
                  <p className="text-white/70 text-base md:text-lg font-medium leading-relaxed italic">
                    "{scene.text}"
                  </p>
                </div>
              </motion.div>
            )
          })}
        </div>

        {/* Navigation */}
        <div className="mt-20 flex justify-between items-center pt-10 border-t border-white/[0.03]">
          <button onClick={() => navigate('/script')} className="text-white/20 hover:text-white transition-all text-xs font-light tracking-[0.2em] flex items-center gap-3 uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            BACK
          </button>
          <button
            onClick={() => navigate('/preview')}
            className="group flex items-center gap-4 text-white/60 hover:text-white transition-all font-light tracking-[0.2em] text-xs uppercase cursor-pointer"
          >
            CONTINUE
            <div className="w-8 h-px bg-white/10 group-hover:w-12 group-hover:bg-white/40 transition-all" />
          </button>
        </div>
      </div>
    </WorkflowLayout>
  )
}

