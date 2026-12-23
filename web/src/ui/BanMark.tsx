import './BanMark.css'

/**
 * Next to a champion of ours that the opponent often bans. A triangle: nothing else in the app is one, and
 * the ring with a line is only for what is already banned.
 */
export const BanMark = () => (
  <svg className="ban-mark" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M8 2.2 14.6 13.8H1.4Z" />
    <path d="M8 6.4v3.6M8 11.6v.6" />
  </svg>
)
