import { readFile, writeFile, unlink } from 'node:fs/promises'

// Keep third-party license text with the app even when the HTML is copied alone.
const html = await readFile('dist/index.html', 'utf8')
const notices = await readFile('dist/licenses.txt', 'utf8')
const text = notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
await writeFile(
  'dist/index.html',
  html.replace('</body>', () => `<pre hidden id="third-party-notices">${text}</pre></body>`),
)
await unlink('dist/licenses.txt')
