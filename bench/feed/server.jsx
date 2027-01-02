import { renderToString } from 'react-dom/server'
import { MoreScript } from 'use-more/server'
import { Feed } from './feed.jsx'

const SENTENCES = [
  'The ferry left the harbour a little after six, while the lamps along the pier were still lit.',
  'Nobody on deck said much.',
  'A dog slept against the warm side of the funnel, and the gulls kept pace with us as far as the breakwater.',
  'By the time the sun cleared the headland we could see the island, low and green.',
  'We tied up before eight.',
  'Does anyone know a good bakery near the station that opens early on Sundays?',
  'I finally fixed the bike, and it only took three trips to the shop.',
  'The second half was better than the first, but the ending still felt rushed.',
  'Thanks to everyone who came out last night 🎉',
  'If you are upgrading this week, read the migration notes first, because two of the defaults changed.',
]
const LENGTHS = [{ share: 0.35, min: 1, max: 2 }, { share: 0.4, min: 4, max: 8 }, { share: 0.25, min: 10, max: 20 }]

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makePosts(count) {
  const random = mulberry32(1), int = (min, max) => min + Math.floor(random() * (max - min + 1))
  return Array.from({ length: count }, (_, id) => {
    let roll = random()
    const { min, max } = LENGTHS.find(({ share }) => (roll -= share) < 0) ?? LENGTHS.at(-1)
    const text = Array.from({ length: int(min, max) }, (_, i) => (i ? (i % 5 ? ' ' : '\n\n') : '') + SENTENCES[int(0, SENTENCES.length - 1)]).join('')
    return { id, author: `Author ${int(1, 400)}`, time: `${int(1, 23)} h`, text, link: random() < 0.15 ? `https://example.com/story/${id}` : null, photo: random() < 0.3, likes: int(0, 900) }
  })
}

export function render({ count, prepaint }) {
  const posts = makePosts(count)
  const data = JSON.stringify({ posts, prepaint }).replaceAll('<', '\\u003c')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Feed</title><link rel="stylesheet" href="/client.css">${prepaint ? renderToString(<MoreScript />) : ''}<script defer src="/client.js"></script></head><body><div id="root">${renderToString(<Feed posts={posts} prepaint={prepaint} />)}</div><script type="application/json" id="data">${data}</script></body></html>`
}
