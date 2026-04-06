import { motion } from 'framer-motion'

/**
 * AvatarPreviewCard — Displays a large avatar preview based on gender selection.
 *
 * BACKEND INTEGRATION:
 * - Replace the placeholder imageUrl with real avatar URL from API
 * - Add props like `avatarName`, `avatarStyle`, etc. as needed
 *
 * @param {string}  imageUrl      — URL to the avatar image
 * @param {string}  name          — Avatar name/identifier
 * @param {string}  gender        — Selected gender for styling context
 * @param {boolean} isLoading     — Show loading state
 * @param {string}  className     — Additional Tailwind classes
 */
export default function AvatarPreviewCard({
  imageUrl,
  name,
  gender,
  isLoading = false,
  className = '',
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 200, damping: 20 }}
      className={`
        relative rounded-3xl overflow-hidden
        bg-gradient-to-br from-purple-500/20 to-blue-500/20
        border border-white/10 backdrop-blur-sm
        aspect-square
        flex items-center justify-center
        ${className}
      `}
    >
      {/* Gradient background glow */}
      <div className="absolute inset-0 bg-gradient-to-br from-purple-600/10 via-transparent to-blue-600/10 pointer-events-none" />

      {/* Loading shimmer state */}
      {isLoading ? (
        <div className="w-full h-full bg-gradient-to-r from-white/5 via-white/10 to-white/5 animate-pulse" />
      ) : imageUrl ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="w-full h-full relative"
        >
          <img
            src={imageUrl}
            alt={name || 'Avatar preview'}
            className="w-full h-full object-cover"
          />
          
          {/* Subtle vignette overlay */}
          <div className="absolute inset-0 bg-gradient-radial from-transparent via-transparent to-black/20 pointer-events-none" />
        </motion.div>
      ) : (
        <div className="text-center text-white/40">
          <p className="text-sm">No preview available</p>
        </div>
      )}

      {/* Info card footer */}
      {!isLoading && name && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-4 sm:p-6"
        >
          <p className="text-white font-semibold text-sm sm:text-base">{name}</p>
          <p className="text-white/50 text-xs sm:text-sm capitalize mt-1">Generated {gender} Avatar</p>
        </motion.div>
      )}
    </motion.div>
  )
}
