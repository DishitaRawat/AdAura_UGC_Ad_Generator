import { createContext, useContext, useState } from 'react'

const AdauraContext = createContext(null)

export function AdauraProvider({ children }) {
  // ── Product form data (populated by Page 1)
  const [productData, setProductData] = useState(null)

  // ── Product ID returned by backend POST /api/products (Page 1)
  const [productId, setProductIdState] = useState(() => {
    const saved = sessionStorage.getItem('adaura_product_id')
    return saved ? parseInt(saved, 10) : null
  })

  const setProductId = (id) => {
    setProductIdState(id)
    if (id != null) sessionStorage.setItem('adaura_product_id', String(id))
    else sessionStorage.removeItem('adaura_product_id')
  }

  // ── Highest step the user has completed (persisted so stepper stays unlocked on back-nav)
  const [maxCompletedStep, setMaxCompletedStepState] = useState(() => {
    const saved = sessionStorage.getItem('adaura_max_step')
    return saved ? parseInt(saved, 10) : 0
  })

  const setMaxCompletedStep = (step) => {
    setMaxCompletedStepState(step)
    sessionStorage.setItem('adaura_max_step', String(step))
  }

  // ── Avatar chosen on Page 2
  const [selectedAvatar, setSelectedAvatar] = useState(null)

  // ── Composition result from Page 3
  const [compositionData, setCompositionData] = useState(null)

  // ── Script chosen on Page 4
  const [selectedScript, setSelectedScript] = useState(null)

  // ── Selected variation index (1, 2, or 3) for Veo-3
  const [selectedVariation, setSelectedVariation] = useState(null)

  // ── Video clips from Page 5 polling { hook, body, cta }
  const [videoClips, setVideoClips] = useState(null)

  // ── Final merged video from Page 6
  const [mergedVideoUrl, setMergedVideoUrl] = useState(null)

  // ── Final video data (legacy)
  const [videoData, setVideoData] = useState(null)

  // ── Reset everything — call before starting a new project
  const resetContext = () => {
    setProductData(null)
    setProductId(null)            // also clears sessionStorage via the setter
    setMaxCompletedStep(0)
    setSelectedAvatar(null)
    setCompositionData(null)
    setSelectedScript(null)
    setSelectedVariation(null)
    setVideoClips(null)
    setMergedVideoUrl(null)
    setVideoData(null)
  }

  return (
    <AdauraContext.Provider
      value={{
        productData,      setProductData,
        productId,        setProductId,
        maxCompletedStep, setMaxCompletedStep,
        selectedAvatar,   setSelectedAvatar,
        compositionData,  setCompositionData,
        selectedScript,   setSelectedScript,
        selectedVariation, setSelectedVariation,
        videoClips,       setVideoClips,
        mergedVideoUrl,   setMergedVideoUrl,
        videoData,        setVideoData,
        resetContext,
      }}
    >
      {children}
    </AdauraContext.Provider>
  )
}

export function useAdaura() {
  const ctx = useContext(AdauraContext)
  if (!ctx) throw new Error('useAdaura must be used within <AdauraProvider>')
  return ctx
}
