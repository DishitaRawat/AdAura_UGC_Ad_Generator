import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import ProgressStepper from '../common/ProgressStepper';
import { useAdaura } from '../../context/AdauraContext';

const C = {
  bg: '#020617',
  purple: '#8b5cf6',
  border: 'rgba(148,163,184,0.25)',
  textSub: '#94a3b8',
};

/**
 * WorkflowLayout — A shared layout for all 7 steps of the AdAura creation workflow.
 * Provides consistent premium background, stepper, and header styling.
 */
export default function WorkflowLayout({ 
  currentStep, 
  stepName, 
  title, 
  subtitle, 
  children, 
  onStepClick 
}) {
  const { maxCompletedStep, setMaxCompletedStep } = useAdaura()

  // Keep maxCompletedStep in sync as the user moves forward through the workflow
  useEffect(() => {
    if (currentStep > maxCompletedStep) {
      setMaxCompletedStep(currentStep)
    }
  }, [currentStep])
  return (
    <motion.div
      className="min-h-screen w-full flex flex-col relative overflow-hidden transition-all duration-300 ease-in-out"
      style={{ background: `linear-gradient(180deg, ${C.bg} 0%, ${C.bg} 100%)`, fontFamily: "'Outfit', sans-serif" }}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: 'easeOut' }}
    >
      {/* Premium Background Animated Blurs */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div 
          className="absolute top-0 left-0 w-full h-[350px] opacity-70" 
          style={{ 
            background: 'linear-gradient(90deg, #104d5d 0%, #421658 50%, #5e1428 100%)', 
            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 30%, rgba(0,0,0,0) 100%)', 
            WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 30%, rgba(0,0,0,0) 100%)' 
          }} 
        />
        <motion.div 
          className="absolute -top-[20%] -left-[10%] w-[50vw] h-[50vw] rounded-full mix-blend-screen" 
          style={{ background: 'radial-gradient(circle, rgba(168,85,247,0.2) 0%, transparent 70%)', filter: 'blur(80px)' }} 
          animate={{ x: ['0vw', '25vw', '-10vw', '0vw'], y: ['0vh', '15vh', '30vh', '0vh'], scale: [1, 1.2, 0.9, 1] }} 
          transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }} 
        />
        <motion.div 
          className="absolute top-[30%] -right-[15%] w-[60vw] h-[60vw] rounded-full mix-blend-screen" 
          style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.15) 0%, transparent 70%)', filter: 'blur(100px)' }} 
          animate={{ x: ['0vw', '-30vw', '10vw', '0vw'], y: ['0vh', '-20vh', '20vh', '0vh'], scale: [1, 1.1, 1.4, 1] }} 
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut', delay: 1 }} 
        />
        <motion.div 
          className="absolute -bottom-[20%] left-[10%] w-[55vw] h-[55vw] rounded-full mix-blend-screen" 
          style={{ background: 'radial-gradient(circle, rgba(236,72,153,0.15) 0%, transparent 70%)', filter: 'blur(90px)' }} 
          animate={{ x: ['0vw', '30vw', '-20vw', '0vw'], y: ['0vh', '-30vh', '10vh', '0vh'], scale: [1, 1.3, 0.9, 1] }} 
          transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut', delay: 2 }} 
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(139,92,246,0.06)_0%,_transparent_70%)]" />
      </div>

      <section className="pt-24 pb-24 relative z-10" style={{ paddingLeft: '25px', paddingRight: '25px' }}>
        <div className="w-full max-w-[1000px] mx-auto px-4 sm:px-6 pt-2">
          {/* Stepper */}
          <ProgressStepper currentStep={currentStep} maxCompletedStep={maxCompletedStep} onStepClick={onStepClick} />

          {/* Header */}
          <motion.div 
            className="text-center mb-12" 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ delay: 0.2, duration: 0.6 }}
          >
            <div 
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium mb-6" 
              style={{ background: 'rgba(255,255,255,0.05)', border: `1px solid ${C.border}`, color: C.textSub }}
            >
              <span style={{ color: C.purple }}>●</span> Step {currentStep} of 7 — {stepName}
            </div>
            
            <h1 className="text-5xl md:text-6xl font-bold mb-4 tracking-tight drop-shadow-xl text-white">
              {title}
            </h1>
            
            {subtitle && (
              <p className="text-lg max-w-2xl mx-auto text-gray-300/80 font-light tracking-wide">
                {subtitle}
              </p>
            )}
          </motion.div>

          {/* Main Content */}
          <div className="relative z-10 w-full min-h-[400px]">
            {children}
          </div>

          {/* Global Production Footer */}
          <div className="mt-24 border-t border-white/5 pt-12 flex flex-col md:flex-row justify-between items-center gap-6 text-[9px] font-bold uppercase tracking-[0.3em] text-white/30 select-none">
            <div className="flex items-center gap-4">
              <p className="hover:text-white/60 transition-colors">© 2026 AdAura Studio • Cinematic Content Engine</p>
              <div className="w-1 h-[1px] bg-white/10 hidden md:block" />
              <p className="hidden md:block opacity-60">Studio Workshop V1.2</p>
            </div>
            
            <div className="flex items-center gap-8">
              <div className="flex items-center gap-2 group cursor-help transition-all duration-300 hover:text-emerald-400/80">
                <div className="w-1 h-1 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)] group-hover:scale-150 transition-transform" />
                <span className="opacity-80 group-hover:opacity-100 transition-opacity tracking-[0.4em]">Engine: Stable AI Core</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
