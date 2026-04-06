import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

const mediaItems = [
  { type: 'video', src: '/assets/videos/Flow_delpmaspu_.mp4', colSpan: 'col-span-1', rowSpan: 'row-span-1' },
  { type: 'image', src: '/assets/images/Whisk_0d0fa1470863f9e934d4de3049681274dr.jpeg', colSpan: 'col-span-1', rowSpan: 'row-span-2' },
  { type: 'video', src: '/assets/videos/Man_promoting_luxury_wristwatch_delpmaspu_.mp4', colSpan: 'col-span-2', rowSpan: 'row-span-1' },
  { type: 'image', src: '/assets/images/Whisk_11a81526257de21ac9f424ad7691fa8bdr.jpeg', colSpan: 'col-span-1', rowSpan: 'row-span-1' },

  { type: 'video', src: '/assets/videos/Woman_promoting_luxury_perfume_delpmaspu_.mp4', colSpan: 'col-span-1', rowSpan: 'row-span-1' },
  { type: 'image', src: '/assets/images/Whisk_81c80b598994e64815b48ee99d5d8d92dr.jpeg', colSpan: 'col-span-1', rowSpan: 'row-span-1' },
  { type: 'video', src: '/assets/videos/Women_walking_in.mp4', colSpan: 'col-span-2', rowSpan: 'row-span-1', objectPosition: 'object-[center_85%]' },
  { type: 'video', src: '/assets/videos/Girl_promoting_sunglasses.mp4', colSpan: 'col-span-1', rowSpan: 'row-span-1', objectPosition: 'object-[center_30%]' },
  { type: 'video', src: '/assets/videos/Women_promoting_saree.mp4', colSpan: 'col-span-1', rowSpan: 'row-span-1' },
];

const BRAND = 'AdAura'.split('');

const LandingPage = () => {
  const navigate = useNavigate();
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const getLetterStyle = (index) => {
    // Smoother transition curve and slightly longer duration
    const smoothTransition = 'filter 0.5s cubic-bezier(0.22, 1, 0.36, 1), text-shadow 0.5s cubic-bezier(0.22, 1, 0.36, 1), transform 0.5s cubic-bezier(0.22, 1, 0.36, 1), color 0.5s cubic-bezier(0.22, 1, 0.36, 1)';

    const baseStyle = {
      transition: smoothTransition,
      willChange: 'filter, transform, text-shadow',
    };

    if (hoveredIndex === null) return baseStyle;

    const distance = Math.abs(index - hoveredIndex);

    if (distance === 0) {
      // The hovered letter: intense blur + glow, NO transform to prevent shifting
      return {
        ...baseStyle,
        filter: 'blur(10px)',
        textShadow: `
          0 0 20px rgba(255,255,255,1),
          0 0 40px rgba(255,255,255,0.8),
          0 0 70px rgba(255,255,255,0.5)
        `,
        color: '#ffffff',
      };
    } else if (distance === 1) {
      // Adjacent letters: stronger blur + glow falloff to widen radius
      return {
        ...baseStyle,
        filter: 'blur(5px)',
        textShadow: `
          0 0 15px rgba(255,255,255,0.6),
          0 0 30px rgba(255,255,255,0.3)
        `,
      };
    } else if (distance === 2) {
      // Two away: moderate blur to widen radius
      return {
        ...baseStyle,
        filter: 'blur(3px)',
        textShadow: `
          0 0 10px rgba(255,255,255,0.3),
          0 0 20px rgba(255,255,255,0.1)
        `,
      };
    } else if (distance === 3) {
      // Three away: slight blur for smoother falloff
      return {
        ...baseStyle,
        filter: 'blur(1.5px)',
        textShadow: '0 0 5px rgba(255,255,255,0.1)',
      };
    } else {
      // Far letters: smooth transition back
      return baseStyle;
    }
  };

  return (
    <div className="relative w-dvw h-dvh overflow-hidden font-sans text-white bg-[#111]">
      {/* Background Grid */}
      <motion.div
        className="absolute top-4 right-4 bottom-4 left-4 grid grid-cols-4 grid-rows-3 gap-4"
        initial={{ opacity: 0, scale: 1.05, filter: 'blur(10px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        transition={{ delay: 0.8, duration: 2.5, ease: "easeInOut" }}
      >
        {mediaItems.map((item, i) => (
          <div key={i} className={`relative rounded-3xl overflow-hidden shadow-2xl group ${item.colSpan} ${item.rowSpan}`}>
            <div className="absolute inset-0 bg-black/40 z-10 transition-colors duration-500 group-hover:bg-black/10"></div>
            {item.type === 'video' ? (
              <video
                src={item.src}
                autoPlay
                muted
                loop
                playsInline
                className={`w-full h-full object-cover ${item.objectPosition || 'object-center'} transform transition-transform duration-[20s] ease-linear hover:scale-110 scale-105`}
              />
            ) : (
              <img
                src={item.src}
                alt=""
                className={`w-full h-full object-cover ${item.objectPosition || 'object-center'} transform transition-transform duration-[20s] ease-linear hover:scale-110 scale-105`}
              />
            )}
          </div>
        ))}
        {/* Base dark overlay to make text pop */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d0d0d]/50 via-transparent to-[#0d0d0d]/50 z-20 pointer-events-none"></div>
      </motion.div>

      {/* Overlay Layer for Organic Corner/Edge Clouds */}
      <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden">
        {/* Soft Base Edge Gradients */}
        <div className="absolute top-0 left-0 right-0 bg-gradient-to-b from-[#000000]/90 to-transparent h-[15vh]"></div>
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#000000]/90 to-transparent h-[20vh]"></div>

        {/* Top-Left Corner Cloud */}
        <motion.div
          className="absolute top-[-30%] left-[-15%] w-[40%] h-[40%] bg-[#000000] rounded-full blur-[100px]"
          animate={{ x: ['0%', '15%', '0%'], y: ['0%', '15%', '0%'], scale: [1, 1.2, 1] }}
          transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Top-Right Corner Cloud */}
        <motion.div
          className="absolute top-[-30%] right-[-15%] w-[40%] h-[40%] bg-[#050505] rounded-full blur-[110px]"
          animate={{ x: ['0%', '-20%', '0%'], y: ['0%', '15%', '0%'], scale: [1.1, 1, 1.3] }}
          transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Bottom-Left Corner Cloud */}
        <motion.div
          className="absolute bottom-[-20%] left-[-30%] w-[50%] h-[50%] bg-[#000000] rounded-full blur-[120px]"
          animate={{ x: ['0%', '15%', '0%'], y: ['0%', '-15%', '0%'], scale: [1, 1.1, 1] }}
          transition={{ duration: 25, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        />

        {/* Bottom-Right Corner Cloud */}
        <motion.div
          className="absolute bottom-[-30%] right-[-30%] w-[50%] h-[50%] bg-[#020202] rounded-full blur-[110px]"
          animate={{ x: ['0%', '-15%', '0%'], y: ['0%', '-20%', '0%'], scale: [1.2, 1, 1.1] }}
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut", delay: 2 }}
        />

        {/* Top Center Uneven Drift */}
        <motion.div
          className="absolute top-[-10%] left-[10%] w-[80%] h-[20%] bg-[#050505] rounded-full blur-[80px]"
          animate={{ x: ['0%', '10%', '-5%', '0%'], scaleY: [1, 1.5, 1] }}
          transition={{ duration: 28, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Bottom Center Uneven Drift */}
        <motion.div
          className="absolute bottom-[-15%] left-[5%] w-[90%] h-[25%] bg-[#000000] rounded-[100%] blur-[90px]"
          animate={{ x: ['0%', '-10%', '10%', '0%'], scaleY: [1, 1.4, 1.1, 1] }}
          transition={{ duration: 32, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>

      {/* Main Content */}
      <div className="absolute inset-0 z-30 flex flex-col items-center justify-center">

        {/* Brand Name with per-letter hover blur (Flow logo style) */}
        <motion.div
          className="flex flex-col items-center justify-center relative z-40"
          initial={{ filter: 'blur(80px)', scale: 1.5, opacity: 0 }}
          animate={{ filter: 'blur(0px)', scale: 1, opacity: 1 }}
          transition={{ duration: 2.5, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
        >
          <h1
            className="font-sans font-bold tracking-tighter leading-none text-white mix-blend-screen select-none cursor-default"
            style={{
              fontSize: 'clamp(100px, 18vw, 220px)',
              textShadow: '0 0 80px rgba(255,255,255,0.3)',
            }}
          >
            {BRAND.map((letter, i) => (
              <span
                key={i}
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
                style={{
                  display: 'inline-block',
                  ...getLetterStyle(i),
                }}
              >
                {letter}
              </span>
            ))}
          </h1>
        </motion.div>

        {/* Tagline */}
        <motion.div
          className="mt-6 flex flex-col items-center gap-10 z-40"
          initial={{ opacity: 0, filter: 'blur(10px)' }}
          animate={{ opacity: 1, filter: 'blur(0px)' }}
          transition={{ delay: 1.5, duration: 2, ease: "easeOut" }}
        >
          <p className="text-2xl md:text-[28px] font-medium text-white/80">
            Where the next wave of storytelling happens
          </p>

          <motion.button
            onClick={() => navigate('/login')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              paddingTop: '28px',
              paddingBottom: '28px',
              paddingLeft: '55px',
              paddingRight: '55px',
              backgroundColor: 'rgba(42, 43, 46, 0.75)',
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#ffffff',
              borderRadius: '80px',
              fontFamily: 'sans-serif',
              fontWeight: '500',
              fontSize: '30px',
              lineHeight: '1',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
            whileHover={{
              backgroundColor: 'rgba(255, 255, 255, 0.15)',
              borderColor: 'rgba(255, 255, 255, 0.4)',
              boxShadow: '0 0 30px rgba(255, 255, 255, 0.15), inset 0 0 20px rgba(255, 255, 255, 0.05)',
              textShadow: '0 0 15px rgba(255, 255, 255, 0.8)',
              transition: { duration: 0.2, ease: "easeOut" } // Fast, responsive hover transition
            }}
            whileTap={{ scale: 0.97 }}
            initial={{ opacity: 0, y: 20 }}
            // Apply the 1s delay and fade-in ONLY to the initial load animation
            animate={{
              opacity: 1,
              y: 0,
              transition: { delay: 2.1, duration: 1, ease: "easeOut" }
            }}
          >
            Create with Studio
          </motion.button>
        </motion.div>
      </div>

    </div>
  );
};

export default LandingPage;