import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { CheckCircle2, Download, LayoutDashboard, Film, Loader2 } from 'lucide-react'
import WorkflowLayout from '../../components/layout/WorkflowLayout'
import { useAdaura } from '../../context/AdauraContext'
import { mergeVideos, markExported, fetchProduct } from '../../services/api'

export default function Export() {
  const navigate = useNavigate()
  const { productId, productData: ctxProductData } = useAdaura()

  // 'merging' | 'ready' | 'error'
  const [mergeState, setMergeState] = useState('merging')
  const [mergedUrl, setMergedUrl] = useState(null)
  const [mergeError, setMergeError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [exported, setExported] = useState(false)
  const [productName, setProductName] = useState(ctxProductData?.name || '')
  const [productPlatform, setProductPlatform] = useState(ctxProductData?.platform || '')

  useEffect(() => {
    if (!productId) { setMergeState('error'); setMergeError('No product selected.'); return }
    // Fetch product meta for name & platform
    fetchProduct(productId).then(p => {
      if (p.product_type) setProductName(p.product_type)
      else if (p.name) setProductName(p.name)
      if (p.platform) setProductPlatform(p.platform.toLowerCase())
    }).catch(() => {})
    mergeVideos(productId)
      .then(data => {
        setMergedUrl(data.video_url)
        setMergeState('ready')
      })
      .catch(err => {
        setMergeError(err.message || 'Failed to merge videos.')
        setMergeState('error')
      })
  }, [productId])

  const handleDownload = async () => {
    if (!mergedUrl) return
    setDownloading(true)
    const a = document.createElement('a')
    a.href = mergedUrl
    a.download = 'adaura-ad.mp4'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    if (productId) {
      try { await markExported(productId) } catch (e) { /* non-blocking */ }
    }
    setDownloading(false)
    setExported(true)
  }

  return (
    <WorkflowLayout
      currentStep={7}
      stepName="Export"
      title={<>Deliver Your <span className="bg-gradient-to-r from-purple-400 via-pink-500 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">Masterpiece</span></>}
      subtitle="Your three scenes have been seamlessly merged into one broadcast-ready ad."
      onStepClick={(to) => { if (to && to !== '/export') navigate(to) }}
    >
      <div className="relative pb-28 max-w-7xl mx-auto">

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">

          {/* Left meta panel */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-3 space-y-8 flex flex-col lg:items-end order-2 lg:order-1"
          >
            <div className="space-y-6 w-full max-w-[200px]">
              <div className="space-y-3 p-4 rounded-2xl bg-white/[0.02] border border-white/5">
                {[
                  ['Product',    productName || '—'],
                  ['Format',     'H.264 MP4'],
                  ['Ratio',      '9 : 16'],
                  ['Ready for',  'Social / Ads'],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between items-center gap-2 text-[9px] font-bold uppercase tracking-widest">
                    <span className="text-white/20 shrink-0">{k}</span>
                    <span className="text-white/60 text-right truncate max-w-[110px]" title={v}>{v}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap lg:justify-end gap-2">
                {productPlatform ? (
                  <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-white/40 text-[8px] font-bold uppercase tracking-widest">
                    {productPlatform === 'instagram' ? 'Instagram Reels'
                      : productPlatform === 'youtube' ? 'YouTube Shorts'
                      : productPlatform === 'tiktok' ? 'TikTok'
                      : productPlatform === 'facebook' ? 'Facebook Reels'
                      : productPlatform}
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-white/40 text-[8px] font-bold uppercase tracking-widest">Social / Ads</span>
                )}
              </div>
            </div>
          </motion.div>

          {/* Center — video player */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-6 flex flex-col items-center gap-8 order-1 lg:order-2"
          >
            <div className="relative max-w-[300px] w-full">
              {/* Ambient glow */}
              <div className="absolute -inset-12 bg-purple-500/10 blur-[100px] rounded-full pointer-events-none" />

              <div className="aspect-[9/16] relative rounded-[3rem] border border-white/10 bg-[#0d0c1b] overflow-hidden shadow-[0_50px_100px_rgba(0,0,0,0.8)] ring-1 ring-white/5">
                <AnimatePresence mode="wait">
                  {mergeState === 'merging' && (
                    <motion.div key="merging" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-[#020617]/80 backdrop-blur-2xl"
                    >
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ repeat: Infinity, duration: 5, ease: 'linear' }}
                        className="w-24 h-24 rounded-full border-t border-r border-purple-500/30"
                      />
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                        <Loader2 className="w-7 h-7 text-purple-400 animate-spin" />
                        <span className="text-purple-400/70 text-[9px] font-black uppercase tracking-[0.4em] mt-2 animate-pulse">Processing…</span>
                      </div>
                    </motion.div>
                  )}
                  {mergeState === 'error' && (
                    <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center"
                    >
                      <Film size={28} className="text-white/10" />
                      <p className="text-red-400/80 text-[10px] font-bold uppercase tracking-widest">{mergeError}</p>
                    </motion.div>
                  )}
                  {mergeState === 'ready' && mergedUrl && (
                    <motion.video
                      key="video"
                      initial={{ filter: 'blur(20px)', opacity: 0 }}
                      animate={{ filter: 'blur(0px)', opacity: 1 }}
                      transition={{ duration: 1.4, ease: 'circOut' }}
                      src={mergedUrl}
                      className="w-full h-full object-cover"
                      controls
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="auto"
                    />
                  )}
                </AnimatePresence>

                {/* Ready for Broadcast — top-left badge inside card */}
                {mergeState === 'ready' && (
                  <div className="absolute top-5 left-5 z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/50 backdrop-blur-md border border-emerald-500/30 pointer-events-none">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]" />
                    <span className="text-emerald-400/90 text-[8px] font-black uppercase tracking-[0.25em]">Ready for Broadcast</span>
                  </div>
                )}
              </div>
            </div>
          </motion.div>

          {/* Right actions */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-3 flex flex-col items-start gap-5 order-3"
          >
            <div className="w-full max-w-[220px] space-y-4">
              <AnimatePresence mode="wait">
                {exported ? (
                  <motion.div
                    key="success"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
                  >
                    <CheckCircle2 size={16} />
                    <span className="text-xs font-black uppercase tracking-widest">Downloaded!</span>
                  </motion.div>
                ) : (
                  <motion.button
                    key="download"
                    onClick={handleDownload}
                    disabled={mergeState !== 'ready' || downloading}
                    className="w-full flex items-center justify-center gap-3 py-5 rounded-2xl bg-white text-black font-black text-[11px] uppercase tracking-widest hover:bg-purple-500 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-xl active:scale-95"
                  >
                    {downloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    {downloading ? 'Saving…' : 'Download Ad'}
                  </motion.button>
                )}
              </AnimatePresence>
              <button
                onClick={() => navigate('/projects')}
                className="w-full flex items-center justify-center gap-3 py-4 rounded-2xl bg-white/5 border border-white/10 text-white/40 hover:text-white hover:bg-white/10 transition-all text-[10px] font-bold uppercase tracking-widest"
              >
                <LayoutDashboard size={15} />
                Dashboard
              </button>
            </div>
          </motion.div>

        </div>

        {/* Navigation */}
        <div className="mt-20 flex justify-start items-center pt-10 border-t border-white/[0.03]">
          <button onClick={() => navigate('/preview')} className="text-white/20 hover:text-white transition-all text-xs font-light tracking-[0.2em] flex items-center gap-3 uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            BACK
          </button>
        </div>
      </div>
    </WorkflowLayout>
  )
}
