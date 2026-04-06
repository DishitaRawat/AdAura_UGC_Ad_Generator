import React from 'react'
import { motion } from 'framer-motion'

const STEPS = [
  { id: 1, label: 'Details' },
  { id: 2, label: 'Avatar' },
  { id: 3, label: 'Compose' },
  { id: 4, label: 'Script' },
  { id: 5, label: 'Storyboard' },
  { id: 6, label: 'Preview' },
  { id: 7, label: 'Export' },
]

/**
 * ProgressStepper — Shows the current step in the 7-step workflow.
 *
 * @param {number} currentStep — Active step number (1–7).
 */
export default function ProgressStepper({ currentStep, maxCompletedStep = 0, onStepClick }) {
  const stepRoutes = {
    1: '/product-details',
    2: '/gender',
    3: '/compose',
    4: '/script',
    5: '/video-gen',
    6: '/preview',
    7: '/export',
  }

  return (
    <div className="w-full flex items-center justify-center gap-4 py-6 mb-8">
      {STEPS.map((step, idx) => {
        const isActive = step.id === currentStep
        const isCompleted = step.id < currentStep || step.id <= maxCompletedStep
        const isLast = idx === STEPS.length - 1
        const canNavigate = isCompleted && !isActive && typeof onStepClick === 'function'

        return (
          <React.Fragment key={step.id}>
            <motion.div
              className={[
                'flex flex-col items-center gap-2 min-w-[88px] rounded-lg',
                canNavigate ? 'cursor-pointer hover:opacity-90' : 'cursor-default',
              ].join(' ')}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              onClick={() => {
                if (canNavigate) onStepClick(stepRoutes[step.id])
              }}
            >
              <motion.div
                className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-semibold border-2 transition-all duration-300"
                style={{
                  borderColor: isActive ? '#a855f7' : isCompleted ? '#8b5cf6' : 'rgba(255,255,255,0.18)',
                  background: isActive
                    ? 'linear-gradient(135deg, rgba(139,92,246,0.35), rgba(59,130,246,0.3))'
                    : isCompleted
                    ? '#8b5cf6'
                    : 'transparent',
                  color: isActive || isCompleted ? '#ffffff' : '#94a3b8',
                  boxShadow: isActive ? '0 0 20px rgba(168,85,247,0.4)' : 'none',
                }}
                animate={isActive ? { scale: [1, 1.08, 1] } : {}}
                transition={isActive ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.3 }}
              >
                {isCompleted ? '✓' : step.id}
              </motion.div>
              <span className="text-xs font-medium text-center" style={{ color: isActive ? '#a855f7' : isCompleted ? '#8b5cf6' : '#94a3b8' }}>
                {step.label}
              </span>
            </motion.div>

            {!isLast && <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent max-w-[68px]" />}
          </React.Fragment>
        )
      })}
    </div>
  )
}
