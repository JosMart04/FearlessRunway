/** Right under an answer, as big as what it says matters. Nothing when there is nothing to warn of. */
export function Caution({ notes }: { notes: (string | null)[] }) {
  const said = notes.filter((note) => note !== null)
  return said.length > 0 && <p className="caution">{said.join(' ')}</p>
}
