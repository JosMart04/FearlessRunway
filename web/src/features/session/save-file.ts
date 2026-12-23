/** Gives a work to the browser as a file, and says its name. */
export function saveFile(text: string): string {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  link.download = `fearlessrunway-${new Date().toLocaleDateString('en-CA')}.json`
  link.click()
  // Some browsers have not started reading it yet.
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  return link.download
}
