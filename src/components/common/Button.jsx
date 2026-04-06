import { motion } from 'framer-motion'

/**
 * Button — Reusable button component.
 *
 * @param {'primary'|'secondary'|'ghost'} variant
 * @param {'sm'|'md'|'lg'}               size
 * @param {boolean}                       isLoading
 * @param {boolean}                       disabled
 * @param {function}                      onClick
 * @param {string}                        className
 * @param {React.ReactNode}               children
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  onClick,
  className = '',
  children,
  ...rest
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-xl ' +
    'transition-all duration-200 select-none ' +
    'disabled:opacity-50 disabled:cursor-not-allowed'

  const variants = {
    primary:
      'bg-gradient-to-r from-purple-600 to-blue-500 text-white ' +
      'shadow-[0_0_20px_rgba(124,58,237,0.3)] ' +
      'hover:from-purple-500 hover:to-blue-400 ' +
      'hover:shadow-[0_0_30px_rgba(124,58,237,0.5)]',
    secondary:
      'bg-white/10 text-white border border-white/20 ' +
      'hover:bg-white/20 hover:border-white/30',
    ghost:
      'text-purple-300 hover:text-white hover:bg-white/10',
  }

  const sizes = {
    sm: 'px-4 py-2 text-sm',
    md: 'px-6 py-3 text-sm',
    lg: 'px-8 py-4 text-base',
  }

  return (
    <motion.button
      whileTap={disabled || isLoading ? {} : { scale: 0.97 }}
      className={`${base} ${variants[variant] ?? variants.primary} ${sizes[size]} ${className}`}
      onClick={onClick}
      disabled={disabled || isLoading}
      {...rest}
    >
      {isLoading && (
        <svg className="animate-spin h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24">
          <circle
            className="opacity-25"
            cx="12" cy="12" r="10"
            stroke="currentColor" strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      )}
      {children}
    </motion.button>
  )
}
