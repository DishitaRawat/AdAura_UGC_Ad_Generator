import { useLocation, Outlet } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Navbar from './Navbar'

const pageVariants = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
  exit:    { opacity: 0, y: -8, transition: { duration: 0.2, ease: 'easeIn' } },
}

export default function AppLayout() {
  const location = useLocation()

  return (
    <div className="min-h-screen relative overflow-x-hidden bg-[#111]">
      {/* ── Shiny glassy overlay and ambient glows ── */}
      <div className="glassy-bg-overlay" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 left-1/3 w-[500px] h-[500px] bg-purple-700/10 rounded-full blur-[100px]" />
        <div className="absolute top-1/2 -right-20 w-[400px] h-[400px] bg-blue-700/8 rounded-full blur-[90px]" />
        <div className="absolute bottom-0 left-10 w-[300px] h-[300px] bg-purple-900/10 rounded-full blur-[80px]" />
      </div>

      <Navbar />

      {/* ── Page content ── */}
      <main className="relative z-10 min-h-screen">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  )
}
