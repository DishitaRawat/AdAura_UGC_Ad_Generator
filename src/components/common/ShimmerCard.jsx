/**
 * ShimmerCard — Skeleton loading placeholder card.
 *
 * @param {string} className — Extra classes (e.g. height override)
 */
export default function ShimmerCard({ className = '' }) {
  return (
    <div className={`glass-card p-4 overflow-hidden ${className}`}>
      <div className="shimmer-bg rounded-xl w-full aspect-square mb-3" />
      <div className="shimmer-bg rounded-lg h-4 w-2/3 mb-2" />
      <div className="shimmer-bg rounded h-3 w-1/3" />
    </div>
  )
}
