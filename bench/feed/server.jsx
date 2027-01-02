import { renderToString } from 'react-dom/server'
import { MoreScript } from 'use-more/server'
import { Feed } from './feed.jsx'

const WORDS = `about above across after again against almost along already also always among another answer any anyone around ask away back bakery because become before begin behind believe below beside best better between bicycle big bird boat book both bread bridge bring build bus but buy call camera can car carry catch change chapter cheap child choose city clean clear close cloud coat coffee cold come concert cook corner could country cross cup dark day decide deep design different dinner dog door down draw dream drive during each early easy eat edge eight empty end engine enough evening ever every example expect explain eye fall family far farm fast favourite feel few field film find finish fire first fish five floor flower follow food forget found four free fresh friend from front full funny garden get give glass good great green ground group grow guess half hand happen happy harbour hard have hear heavy help here high hill history hold home hope hour house however hundred idea if important inside instead interesting island journey jump just keep kitchen know lake lamp language large last late laugh learn leave left letter library light like line listen little live long look lose lost loud love low lunch make many map market matter maybe mean meet message middle might mile minute mirror miss moment money month more morning mountain move much museum music must name near need never new news next night noise north nothing notice number ocean often old once only open orange order other our outside over own page paint paper park part party pass past path people perhaps photo piano picture place plan plant platform play please point possible practice pretty problem project promise question quick quiet quite rain reach read ready really reason remember repair rest return ride right river road room round run safe same save say school sea season seat second see sell send seven several shade share ship shoe shop short should show shut side simple since sing sister sit slow small snow some song soon sound south speak spring stand start station stay still stone stop storm story street strong student such summer sun sure surprise swim table take talk tall teach tell than thank that their then there these they thing think third this those though three through ticket time tired today together tomorrow tonight too touch towards town train travel tree trip true trust try turn two under understand until up upon use usual valley very village visit voice wait walk wall want warm wash watch water way wear weather week well west what wheel when where which while white who whole why wide will wind window winter wish with without wonder wood word work world worry would write wrong year yellow yes yesterday yet you young your`.split(' ')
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
  const sentence = () => {
    const words = Array.from({ length: int(4, 18) }, () => WORDS[int(0, WORDS.length - 1)]).join(' ')
    return words[0].toUpperCase() + words.slice(1) + (random() < 0.05 ? ' 🎉' : random() < 0.15 ? '?' : '.')
  }
  return Array.from({ length: count }, (_, id) => {
    let roll = random()
    const { min, max } = LENGTHS.find(({ share }) => (roll -= share) < 0) ?? LENGTHS.at(-1)
    const text = Array.from({ length: int(min, max) }, (_, i) => (i ? (i % 5 ? ' ' : '\n\n') : '') + sentence()).join('')
    return { id, author: `Author ${int(1, 400)}`, time: `${int(1, 23)} h`, text, link: random() < 0.15 ? `https://example.com/story/${id}` : null, photo: random() < 0.3, likes: int(0, 900) }
  })
}

export function render({ count, prepaint }) {
  const posts = makePosts(count)
  const data = JSON.stringify({ posts }).replaceAll('<', '\\u003c')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Feed</title><link rel="stylesheet" href="/client.css">${prepaint ? renderToString(<MoreScript />) : ''}<script defer src="/client.js"></script></head><body><div id="root">${renderToString(<Feed posts={posts} prepaint={prepaint} />)}</div><script type="application/json" id="data">${data}</script></body></html>`
}
