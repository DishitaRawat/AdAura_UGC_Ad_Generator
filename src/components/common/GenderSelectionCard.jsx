import { motion } from 'framer-motion'

/**
 * GenderSelectionCard — Reusable gender toggle card component.
 *
 * @param {string}    value      — The gender identifier (e.g., 'male', 'female', 'neutral')
 * @param {string}    label      — Display label (e.g., 'Male', 'Female', 'Non-Binary')
 * @param {string}    icon       — Lucide icon component (optional)
 * @param {boolean}   isSelected — Whether this card is currently selected
 * @param {function}  onChange   — Callback when card is clicked
 * @param {string}    className  — Additional Tailwind classes
 */
export default function GenderSelectionCard({
  value,
  label,
  icon: Icon,
  isSelected = false,
  onChange,
  className = '',
}) {
  return (
    <motion.button
      onClick={() => onChange(value)}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.98 }}
      className={`
        relative w-full p-6 sm:p-8 rounded-2xl
        transition-all duration-300 cursor-pointer
        flex flex-col items-center justify-center gap-4
        border-2 border-transparent
        ${className}
        ${
          isSelected
            ? 'bg-gradient-to-br from-purple-600 to-blue-500 text-white shadow-[0_0_30px_rgba(124,58,237,0.5)] border-purple-400'
            : 'bg-white/5 text-white/70 hover:bg-white/10 border-white/10 hover:border-white/20'
        }
      `}
    >
      {/* Icon */}
      {Icon && (
        <motion.div
          animate={{ scale: isSelected ? 1.2 : 1 }}
          transition={{ type: 'spring', stiffness: 300 }}
        >
          <Icon size={32} strokeWidth={2} />
        </motion.div>
      )}

      {/* Label */}
      <span className={`font-semibold text-lg ${isSelected ? 'text-white' : 'text-white/70'}`}>
        {label}
      </span>

      {/* Selection indicator dot */}
      {isSelected && (
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="absolute top-3 right-3 w-3 h-3 rounded-full bg-white/40 shadow-[0_0_10px_rgba(255,255,255,0.5)]"
        />
      )}
    </motion.button>
  )
}
