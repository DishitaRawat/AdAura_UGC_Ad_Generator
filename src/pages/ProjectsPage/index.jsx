import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import { fetchProjects } from '../../services/api';
import { useAdaura } from '../../context/AdauraContext';

/* ── "Neon Nightshade" Creative Palette ── */
const C = {
  bg: '#0d0c1b', // very deep violet / off-black
  surface: '#17142d', // slightly lighter violet for cards/nav
  coral: '#ff5757', // vivid, punchy coral
  teal: '#00f0ff', // electric cyan/teal
  lemon: '#ffe156', // bright pop of yellow
  textMain: '#ffffff',
  textSub: '#9fa0b8',
};

const TILTS = [8, 10, 7, 9, 11, 8, 10];

/** Map an ai_products status value to the route the user should resume at. */
function resumeRoute(status) {
  switch (status) {
    case 'exported':
    case 'video_merged':       return '/export';
    case 'videos_generated':   return '/preview';
    case 'video_generating':   return '/preview';
    case 'veo3_prompts_generated': return '/preview';
    case 'scripts_generated':  return '/video-gen';
    case 'image_generated':    return '/script';
    // 'completed' was incorrectly set by the old backend after image generation
    case 'completed':          return '/script';
    case 'avatar_selected':    return '/compose';
    case 'pending':
    default:                   return '/gender';
  }
}

/** Map status to the highest step number the user has completed. */
function statusToMaxStep(status) {
  switch (status) {
    case 'exported':
    case 'video_merged':             return 7;
    case 'videos_generated':         return 6;
    case 'veo3_prompts_generated':
    case 'video_generating':         return 5;
    case 'scripts_generated':        return 4;
    case 'image_generated':
    case 'completed':                return 3;
    case 'avatar_selected':          return 2;
    case 'pending':
    default:                         return 1;
  }
}

/* ─────────────────────────────────────────
   ProjectCard
───────────────────────────────────────── */
const ProjectCard = ({ project, tiltDeg, scrollYProgress, onResume }) => {
  const rotate = useTransform(scrollYProgress, [0, 0.6], [tiltDeg, 0]);

  // Cycle through product images if there are multiple
  const allImages = project.all_images?.length ? project.all_images : (project.thumbnail_url ? [project.thumbnail_url] : [])
  const [imgIdx, setImgIdx] = useState(0)
  useEffect(() => {
    if (allImages.length <= 1) return
    const t = setInterval(() => setImgIdx(i => (i + 1) % allImages.length), 2500)
    return () => clearInterval(t)
  }, [allImages.length])
  const displayImg = allImages[imgIdx] || ''

  return (
    <motion.div
      onClick={onResume}
      className="relative w-[220px] md:w-[260px] rounded-2xl overflow-hidden cursor-pointer flex-shrink-0"
      style={{
        aspectRatio: '9/16',
        rotate,
        boxShadow: `0 15px 35px rgba(0,0,0,0.6), 0 0 0 1px ${C.surface}`,
      }}
      whileHover={{
        scale: 1.05,
        boxShadow: `0 20px 40px rgba(0,0,0,0.7), 0 0 0 2px ${C.teal}`
      }}
      transition={{ type: 'spring', stiffness: 200, damping: 20 }}
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <img
        src={displayImg}
        alt={project.title}
        className="absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-700"
        onError={(e) => { e.target.style.display = 'none'; }}
      />

      {/* multi-image dots */}
      {allImages.length > 1 && (
        <div className="absolute top-3 left-3 z-20 flex gap-1">
          {allImages.map((_, i) => (
            <div
              key={i}
              className="rounded-full transition-all duration-300"
              style={{
                width: i === imgIdx ? 12 : 5,
                height: 5,
                background: i === imgIdx ? C.teal : 'rgba(255,255,255,0.3)',
              }}
            />
          ))}
        </div>
      )}

      {/* no-thumbnail placeholder */}
      {!displayImg && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ background: C.surface }}>
          <span className="text-5xl opacity-20">🎬</span>
        </div>
      )}

      {/* gradient overlay */}
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(to top, rgba(13,12,27,0.95) 0%, transparent 60%)` }}
      />

      {/* Status badge */}
      {project.status && (
        <div className="absolute top-3 right-3 z-20">
          {(() => {
            const isExported  = project.status === 'exported' || project.status === 'video_merged';
            const isClipsDone = project.status === 'videos_generated';
            const isScripts   = project.status === 'scripts_generated' || project.status === 'veo3_prompts_generated';
            const isImage     = project.status === 'image_generated';
            const isAvatar    = project.status === 'avatar_selected';
            const isVideo     = project.status === 'video_generating';
            const badgeColor  = isExported ? C.teal : isClipsDone || isScripts || isVideo ? C.lemon : C.coral;
            const label = isExported        ? 'Video Ready'
                        : isClipsDone       ? 'Clips Ready'
                        : isVideo           ? 'Rendering…'
                        : isScripts         ? 'Scripts Ready'
                        : isImage           ? 'Image Ready'
                        : isAvatar          ? 'Avatar Set'
                        : 'In Progress';
            return (
              <span
                className="text-[10px] font-bold tracking-[0.15em] uppercase px-2.5 py-1 rounded-full"
                style={{
                  background: `${badgeColor}22`,
                  color: badgeColor,
                  border: `1px solid ${badgeColor}55`,
                }}
              >
                {label}
              </span>
            );
          })()}
        </div>
      )}

      {/* Title + date */}
      <div className="absolute bottom-4 left-4 right-4">
        <p className="font-bold text-[15px] tracking-wide leading-tight" style={{ color: C.textMain }}>
          {project.title}
        </p>
        {project.updated_at && (
          <p className="text-[11px] mt-1" style={{ color: C.textSub }}>
            {new Date(project.updated_at).toLocaleString(undefined, {
              day: '2-digit', month: 'short', year: 'numeric',
              hour: '2-digit', minute: '2-digit',
            })}
          </p>
        )}
      </div>
    </motion.div>
  );
};

/* ─────────────────────────────────────────
   ProjectsPage
───────────────────────────────────────── */
const ProjectsPage = () => {
  const navigate = useNavigate();
  const { setProductId, setMaxCompletedStep, resetContext } = useAdaura();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const { scrollYProgress } = useScroll();

  const handleResume = (project) => {
    // Restore the product ID into context + sessionStorage so workflow pages can pick it up
    setProductId(project.id);
    setMaxCompletedStep(statusToMaxStep(project.status));
    navigate(resumeRoute(project.status));
  };

  useEffect(() => {
    fetchProjects()
      .then((data) => setProjects(data))
      .catch((err) => console.error('[ProjectsPage] Failed to load projects:', err))
      .finally(() => setLoadingProjects(false));
  }, []);

  useEffect(() => {
    if (sessionStorage.getItem('scroll_to_gallery') === 'true') {
      sessionStorage.removeItem('scroll_to_gallery');
      setTimeout(() => {
        document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth' });
      }, 300);
    }
  }, []);

  const handleCreateProject = () => {
    resetContext()  // clear previous project from context + sessionStorage
    navigate('/product-details')
  };

  return (
    <motion.div
      className="min-h-screen w-full font-sans transition-colors duration-700 m-0 p-0"
      style={{ backgroundColor: C.bg }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      {/* ───────── HERO BANNER ───────── */}
      <section
        className="pb-6"
        style={{ paddingLeft: '25px', paddingRight: '25px', paddingTop: '90px' }}
      >
        <div
          className="w-full h-[300px] md:h-[450px] rounded-[32px] relative overflow-hidden"
          style={{
            boxShadow: `0 30px 60px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(255,255,255,0.1)`
          }}
        >
          <video
            src="/assets/videos/Woman_holding_perfume_202604010005.mp4"
            className="absolute inset-0 w-full h-full object-cover opacity-90 mix-blend-screen"
            autoPlay muted loop playsInline
          />

          {/* Edge Glow for artistic feel */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `radial-gradient(circle at 100% 0%, ${C.teal}33 0%, transparent 40%),
                           radial-gradient(circle at 0% 100%, ${C.coral}33 0%, transparent 40%)`
            }}
          />

          {/* Left Glassmorphic Side Panel */}
          <div className="absolute top-0 bottom-0 left-0 w-8 md:w-24 pointer-events-none z-10 bg-white/5 backdrop-blur-md border-r border-white/10" />

          {/* Right Glassmorphic Side Panel */}
          <div className="absolute top-0 bottom-0 right-0 w-8 md:w-24 pointer-events-none z-10 bg-white/5 backdrop-blur-md border-l border-white/10" />

          {/* Minimal bottom gradient for text */}
          <div
            className="absolute bottom-0 left-0 right-0 h-[60%]"
            style={{
              background: `linear-gradient(to top, rgba(13,12,27,0.9) 0%, transparent 100%)`,
            }}
          />

          {/* Text overlay */}
          <div className="absolute bottom-16 left-16 z-20 max-w-[70%]">
            <h2 className="font-serif font-light text-6xl md:text-8xl leading-none tracking-tight transition-all duration-1000"
              style={{ color: C.textMain, textShadow: '0 10px 30px rgba(0,0,0,0.3)' }}>
              AdAura
            </h2>

            {/* Minimal Luxury Divider */}
            <motion.div
              className="h-[1.5px] bg-gradient-to-r from-teal-400/60 to-transparent my-6"
              initial={{ width: 0 }}
              animate={{ width: '80px' }}
              transition={{ delay: 0.8, duration: 1.5 }}
            />

            <p className="font-sans text-xs md:text-sm font-light tracking-[0.5em] uppercase mt-4 text-white/50"
              style={{ textShadow: '0 2px 10px rgba(0,0,0,0.2)' }}>
              Turns your idea into reality
            </p>
          </div>
        </div>
      </section>

      {/* ───────── CREATE BUTTON ───────── */}
      <div className="w-full flex justify-center relative z-20" style={{ marginTop: '-60px' }}>
        <motion.button
          onClick={handleCreateProject}
          className="flex items-center justify-center gap-4 w-[280px] h-[80px] rounded-full text-[20px] font-medium tracking-[0.1em] cursor-pointer overflow-hidden relative transition-all duration-500"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.03)',
            backdropFilter: 'blur(40px) saturate(180%)',
            WebkitBackdropFilter: 'blur(40px) saturate(180%)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            color: '#ffffff',
            boxShadow: `0 20px 40px rgba(0,0,0,0.4), inset 0 0 0 1px rgba(255,255,255,0.05)`,
            textShadow: '0 0 20px rgba(255,255,255,0.3)',
          }}
          whileHover={{
            scale: 1.05,
            backgroundColor: 'rgba(255, 255, 255, 0.08)',
            borderColor: 'rgba(255, 255, 255, 0.3)',
            boxShadow: `0 25px 50px rgba(0,0,0,0.5), inset 0 0 15px rgba(255,255,255,0.1)`,
            transition: { duration: 0.2 }
          }}
          whileTap={{ scale: 0.96 }}
        >
          {/* Liquid Glass Highlight */}
          <div className="absolute top-0 left-0 right-0 h-1/2 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />

          <span className="relative z-10 flex items-center gap-3">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className="opacity-80">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            New Project
          </span>
        </motion.button>
      </div>

      {/* ───────── SECTION LABEL ───────── */}
      {loadingProjects && (
        <div className="w-full flex justify-center mt-24">
          <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: C.teal, borderTopColor: 'transparent' }} />
        </div>
      )}

      {!loadingProjects && projects.length === 0 && (
        <div className="w-full flex flex-col items-center justify-center mt-24 gap-3">
          <p className="text-lg font-semibold" style={{ color: C.textSub }}>No projects yet</p>
          <p className="text-sm" style={{ color: C.textSub }}>Click "New Project" to create your first ad.</p>
        </div>
      )}

      {!loadingProjects && projects.length > 0 && (
        <div id="gallery" style={{ paddingLeft: '25px', paddingRight: '25px', marginTop: '70px' }}>
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5 opacity-80">
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: C.coral }} />
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: C.lemon }} />
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: C.teal }} />
            </div>
            <h3
              className="text-sm font-black tracking-[0.25em] uppercase"
              style={{ color: C.textSub }}
            >
              Gallery
            </h3>
          </div>
          <div className="mt-4 h-px w-full max-w-sm" style={{ background: `linear-gradient(90deg, ${C.surface}, transparent)` }} />
        </div>
      )}

      {!loadingProjects && projects.length > 0 && (
        <div
          className="pb-40"
          style={{ paddingLeft: '25px', paddingRight: '25px', marginTop: '40px', paddingBottom: '160px' }}
        >
          <div className="flex flex-wrap gap-12 justify-center">
            {projects.map((project, idx) => (
              <ProjectCard
                key={project.id}
                project={project}
                tiltDeg={TILTS[idx % TILTS.length]}
                scrollYProgress={scrollYProgress}
                onResume={() => handleResume(project)}
              />
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default ProjectsPage;