import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Users, User2, User, Sparkles, ChevronLeft } from 'lucide-react'

import WorkflowLayout from '../../components/layout/WorkflowLayout'
import GenderSelectionCard from '../../components/common/GenderSelectionCard'
import AvatarPreviewCard from '../../components/common/AvatarPreviewCard'
import { useAdaura } from '../../context/AdauraContext'

const GENDER_OPTIONS = [
  {
    value: 'male',
    label: 'Male',
    icon: User,
    description: 'Male presenter',
  },
  {
    value: 'female',
    label: 'Female',
    icon: User2,
    description: 'Female presenter',
  },
  {
    value: 'nonbinary',
    label: 'Non-Binary',
    icon: Users,
    description: 'Non-binary presenter',
  },
]

const DUMMY_GENDER_AVATARS = {
  male: {
    id: 'male_preview_001',
    name: 'Premium Male Avatar',
    gender: 'male',
    imageUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&h=600&fit=crop',
  },
  female: {
    id: 'female_preview_001',
    name: 'Premium Female Avatar',
    gender: 'female',
    imageUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=500&h=600&fit=crop',
  },
  nonbinary: {
    id: 'nonbinary_preview_001',
    name: 'Premium Non-Binary Avatar',
    gender: 'nonbinary',
    imageUrl: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=500&h=600&fit=crop',
  },
}

export default function GenderSelection() {
  const navigate = useNavigate()
  const { setSelectedAvatar } = useAdaura()

  const [selectedGender, setSelectedGender] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [previewAvatar, setPreviewAvatar] = useState(null)

  useEffect(() => {
    if (!selectedGender) {
      setPreviewAvatar(null)
      return
    }

    setIsLoading(true)
    const timer = setTimeout(() => {
      setPreviewAvatar(DUMMY_GENDER_AVATARS[selectedGender])
      setIsLoading(false)
    }, 600)

    return () => clearTimeout(timer)
  }, [selectedGender])

  const handleNext = () => {
    if (!selectedGender || !previewAvatar) return
    setSelectedAvatar(previewAvatar)
    navigate('/avatar')
  }

  return (
    <WorkflowLayout
      currentStep={2}
      stepName="Gender"
      title={<>Select Your <span className="bg-gradient-to-r from-purple-400 via-pink-500 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">AI Spokesperson</span></>}
      subtitle="Define the persona of your ad. Select a gender to view our cinematic AI avatars."
      onStepClick={(to) => { if (to && to !== '/gender') navigate(to) }}
    >
      <div className="max-w-5xl mx-auto relative pb-28">
        
        {/* Main Content: Avatar and Gender Choice */}
        <div className="flex flex-col lg:flex-row items-center justify-center gap-12 lg:gap-20">
          
          {/* Avatar Preview Section */}
          <div className="w-full lg:w-1/2 flex justify-center">
            <AvatarPreviewCard
              avatar={previewAvatar}
              isLoading={isLoading}
              selectedGender={selectedGender}
            />
          </div>

          {/* Gender Options Grid */}
          <div className="w-full lg:w-1/2">
            <div className="grid grid-cols-1 gap-6 max-w-sm mx-auto lg:mx-0">
              {GENDER_OPTIONS.map((opt) => (
                <GenderSelectionCard
                  key={opt.value}
                  gender={opt}
                  isSelected={selectedGender === opt.value}
                  onSelect={() => setSelectedGender(opt.value)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* ── Navigation ── */}
        <div className="mt-20 flex justify-between items-center w-full pt-10 border-t border-white/[0.03]">
          <button onClick={() => navigate('/product-details')} className="text-white/20 hover:text-white transition-all text-xs font-light tracking-[0.2em] flex items-center gap-3 uppercase">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            BACK
          </button>
          <button
            onClick={handleNext}
            disabled={!selectedGender || isLoading}
            className={`group flex items-center gap-4 transition-all font-light tracking-[0.2em] text-xs uppercase ${selectedGender && !isLoading ? 'text-white/60 hover:text-white cursor-pointer' : 'text-white/10 cursor-not-allowed'}`}
          >
            CONTINUE
            <div className={`w-8 h-px transition-all ${selectedGender && !isLoading ? 'bg-white/10 group-hover:w-12 group-hover:bg-white/40' : 'bg-white/5'}`} />
          </button>
        </div>
      </div>
    </WorkflowLayout>
  )
}
