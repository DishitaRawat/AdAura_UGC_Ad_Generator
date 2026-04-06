import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { 
  Heart, 
  Briefcase, 
  Zap, 
  BookOpen, 
  TrendingUp, 
  Sparkles, 
  ChevronRight,
  Clock,
  Type,
  Camera,
  Crown,
  Layers,
  Smile,
  Share2,
  CheckCircle2,
  AlertCircle,
  Lock,
} from 'lucide-react'
import WorkflowLayout from '../../components/layout/WorkflowLayout'
import { useAdaura } from '../../context/AdauraContext'
import { generateScripts, fetchProduct } from '../../services/api'

/**
 * ScriptGeneration — Page 4 (Script Selection & Generation)
 * [Feature in progress - to be built by team]
 */
const TONES = [
  { id: 'relatable', label: 'Emotional / Relatable', icon: Heart, color: 'text-pink-400' },
  { id: 'professional', label: 'Professional / Corporate', icon: Briefcase, color: 'text-blue-400' },
  { id: 'energetic', label: 'Energetic / Excited', icon: Zap, color: 'text-yellow-400' },
  { id: 'educational', label: 'Educational / Informative', icon: BookOpen, color: 'text-emerald-400' },
  { id: 'urgent', label: 'Urgent / Sales Focus', icon: TrendingUp, color: 'text-purple-400' },
  { id: 'authentic', label: 'Authentic / Raw UGC', icon: Camera, color: 'text-orange-400' },
  { id: 'luxury', label: 'Luxury / Elegant', icon: Crown, color: 'text-amber-400' },
  { id: 'minimal', label: 'Minimal / Modern', icon: Layers, color: 'text-slate-400' },
  { id: 'funny', label: 'Humorous / Fun', icon: Smile, color: 'text-lime-400' },
  { id: 'viral', label: 'Fast-Paced / Viral', icon: Share2, color: 'text-indigo-400' },
]

export default function ScriptGeneration() {
  const navigate = useNavigate()
  const { productId, selectedScript, setSelectedScript, setSelectedVariation, selectedVariation } = useAdaura()

  // Restore previously generated state from context on mount
  const [selectedTone, setSelectedTone] = useState(selectedScript?.tone || 'relatable')
  const [isGenerating, setIsGenerating] = useState(false)
  const [variations, setVariations] = useState([])
  const [selectedVariationIndex, setSelectedVariationIndex] = useState(selectedVariation || null)
  const [scriptError, setScriptError] = useState('')
  // Restore generatedScript from context if already generated
  const [generatedScript, setGeneratedScriptState] = useState(selectedScript || null)
  // Lock script editing once videos have been generated
  const [isLocked, setIsLocked] = useState(false)

  const LOCKED_STATUSES = ['video_generating', 'videos_generated', 'video_merged', 'exported']

  useEffect(() => {
    if (!productId) return
    fetchProduct(productId)
      .then(p => { if (LOCKED_STATUSES.includes(p.status)) setIsLocked(true) })
      .catch(() => {})
  }, [productId])

  const handleGenerate = async () => {
    setIsGenerating(true)
    setScriptError('')
    setVariations([])
    setSelectedVariationIndex(null)
    setGeneratedScriptState(null)
    try {
      const scripts = await generateScripts(productId, selectedTone)
      setVariations(scripts)
      
      // Automatically select the first (and only) variation if one is returned
      if (scripts && scripts.length > 0) {
        handleSelectVariation(scripts[0])
      }
    } catch (err) {
      console.error('[ScriptGeneration] generateScripts failed:', err)
      setScriptError(err.message || 'Script generation failed. Please try again.')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleSelectVariation = (v) => {
    setSelectedVariationIndex(v.variation)
    // Map backend shape → context shape used by downstream pages
    const scriptData = {
      title: `Script Variation ${v.variation}`,
      tone: v.tone,
      hook: {
        label:    'Hook',
        duration: '5 sec',
        words:    `~${v.hook_word_count} words`,
        text:     v.hook,
        icon:     'Anchor',
      },
      body: {
        label:    'Body',
        duration: '7 sec',
        words:    `~${v.body_word_count} words`,
        text:     v.body,
        icon:     'Mic',
      },
      cta: {
        label:    'CTA',
        duration: '6 sec',
        words:    `~${v.cta_word_count} words`,
        text:     v.cta,
        icon:     'Megaphone',
      },
    }
    setGeneratedScriptState(scriptData)
    setSelectedScript(scriptData)
    setSelectedVariation(v.variation)
  }

  return (
    <WorkflowLayout
      currentStep={4}
      stepName="Script"
      title={<>Generate Your <span className="bg-gradient-to-r from-purple-400 via-pink-500 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">Script</span></>}
      subtitle="Select a tone, review AI-generated scripts, and finalize your core message."
      onStepClick={(to) => { if (to && to !== '/script') navigate(to) }}
    >
      <div className="relative pb-28">

        {/* Tones Section */}
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-6 px-1">
             <div className="h-0.5 w-8 bg-purple-500 rounded-full" />
             <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white/50">Core Concept Tones</span>
          </div>
          <div className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 ${isLocked ? 'pointer-events-none opacity-40' : ''}`}>
            {TONES.map((tone) => {
              const Icon = tone.icon
              const isSelected = selectedTone === tone.id
              return (
                <button
                  key={tone.id}
                  onClick={() => setSelectedTone(tone.id)}
                  disabled={isLocked}
                  className={`flex flex-col items-center justify-center gap-4 aspect-square rounded-3xl border transition-all duration-300 p-4 text-center ${
                    isSelected 
                    ? 'bg-purple-600/15 border-purple-500/60 text-white shadow-[0_0_30px_rgba(168,85,247,0.15)] ring-1 ring-purple-500/30' 
                    : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10 hover:border-white/20'
                  }`}
                >
                  <div className={`p-3 rounded-2xl ${isSelected ? 'bg-white/10' : 'bg-white/5'}`}>
                    <Icon size={24} className={isSelected ? tone.color : 'text-white/30'} />
                  </div>
                  <span className="text-[11px] font-bold tracking-tight leading-tight uppercase px-1">{tone.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Action Bar / Status */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-6 mb-12 p-8 rounded-[2.5rem] bg-white/[0.03] border border-white/5 backdrop-blur-md">
           <div className="flex items-center gap-6">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/10 flex items-center justify-center border border-purple-500/20">
                 <Sparkles size={20} className="text-purple-400" />
              </div>
              <div>
                <h3 className="text-white font-bold text-lg leading-tight">AI UGC Content Engine</h3>
                <p className="text-white/40 text-xs mt-1 uppercase tracking-widest font-semibold">Trained for viral social ad conversion</p>
              </div>
           </div>
           
           {isLocked ? (
             <div className="flex items-center gap-3 px-8 py-5 rounded-3xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
               <Lock size={16} className="flex-shrink-0" />
               <div>
                 <p className="text-[11px] font-black uppercase tracking-[0.2em]">Script Locked</p>
                 <p className="text-amber-400/60 text-[10px] mt-0.5 font-medium">Videos have already been generated. Start a new project to use a different script.</p>
               </div>
             </div>
           ) : (
             <button 
               onClick={handleGenerate}
               disabled={isGenerating}
               className="px-10 py-5 rounded-3xl bg-white text-black font-black uppercase text-[11px] tracking-[0.2em] hover:bg-purple-500 hover:text-white transition-all shadow-2xl active:scale-95 disabled:opacity-50 flex items-center gap-3"
             >
               {isGenerating ? (
                 <>Generating Script...</>
               ) : (
                 <>Generate Script Variation <ChevronRight size={14} /></>
               )}
             </button>
           )}
        </div>

        {/* Error Message */}
        <AnimatePresence>
          {scriptError && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-6 p-5 rounded-[2rem] bg-red-500/10 border border-red-500/20 flex items-center gap-4 max-w-2xl mx-auto"
            >
              <AlertCircle size={18} className="text-red-400 flex-shrink-0" />
              <p className="text-red-300 text-xs tracking-wide">{scriptError}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Script Generated Success Indicator */}
        <AnimatePresence>
          {generatedScript && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-10 flex items-center gap-4 p-6 rounded-[2rem] bg-emerald-500/10 border border-emerald-500/20"
            >
              <CheckCircle2 size={20} className="text-emerald-400 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-emerald-400 text-xs font-black uppercase tracking-[0.2em]">Script Ready</p>
                <p className="text-white/50 text-xs mt-0.5">
                  Generated with <span className="text-white/70 font-semibold">{TONES.find(t => t.id === (generatedScript?.tone || selectedTone))?.label || generatedScript?.tone}</span> tone. Continue to the storyboard to review it.
                </p>
              </div>
              <button
                onClick={() => navigate('/video-gen')}
                className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-[11px] font-black uppercase tracking-[0.15em] hover:bg-emerald-500/30 transition-all whitespace-nowrap"
              >
                View on Storyboard <ChevronRight size={12} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Navigation ── */}
        <div className="mt-20 flex justify-between items-center max-w-[100%] mx-auto pt-10 border-t border-white/[0.03]">
          <button onClick={() => navigate('/compose')} className="text-white/20 hover:text-white transition-all text-xs font-light tracking-[0.2em] flex items-center gap-3 uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            BACK
          </button>
          <button
            onClick={() => navigate('/video-gen')}
            disabled={!generatedScript}
            className={`group flex items-center gap-4 transition-all font-light tracking-[0.2em] text-xs uppercase ${generatedScript ? 'text-white/60 hover:text-white cursor-pointer' : 'text-white/10 cursor-not-allowed'}`}
          >
            CONTINUE
            <div className={`w-8 h-px transition-all ${generatedScript ? 'bg-white/10 group-hover:w-12 group-hover:bg-white/40' : 'bg-white/5'}`} />
          </button>
        </div>
      </div>
    </WorkflowLayout>
  )
}
