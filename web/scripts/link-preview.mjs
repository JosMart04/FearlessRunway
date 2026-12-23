// What a link to the app says of itself, read as a social network does. For the tests and the two checks.

/** Every property of the page by its name, from `property` or `name`. */
export function tagsOf(html) {
  const tags = {}
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/g)) {
    const read = (attribute) => tag.match(new RegExp(`\\b${attribute}="([^"]*)"`))?.[1]
    const name = read('property') ?? read('name')
    if (name) tags[name] = read('content')
  }
  return tags
}

/** Width and height of a PNG, from its first bytes. Null when it is not one. */
export function pngSize(bytes) {
  const file = Buffer.from(bytes)
  if (file.toString('latin1', 1, 4) !== 'PNG' || file.length < 24) return null
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) }
}

/** What is wrong with the preview of a page, next to the picture that it names. */
export function previewProblems(html, picture) {
  const tags = tagsOf(html)
  const problems = ['og:title', 'og:type', 'og:url', 'og:image', 'og:image:alt', 'og:description', 'twitter:card']
    .filter((name) => !tags[name])
    .map((name) => `no ${name}`)
  for (const name of ['og:url', 'og:image']) {
    // Whoever reads it does not know which page it came from.
    if (tags[name] && !tags[name].startsWith('https://')) problems.push(`${name} is not a whole address`)
  }
  const size = picture && pngSize(picture)
  if (!size) problems.push('its picture is not a PNG')
  else if (`${size.width}` !== tags['og:image:width'] || `${size.height}` !== tags['og:image:height']) {
    problems.push(`its picture is ${size.width} x ${size.height}, and it says something else`)
  }
  return problems
}
