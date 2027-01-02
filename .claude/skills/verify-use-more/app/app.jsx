import { useRef } from 'react'
import { useMore } from 'use-more'
import 'use-more/label.css'
import { LINE_BREAKS, SHOWN } from './line-breaks.mjs'
import { SCREEN_READER, SHOWN as READ_LINES } from './screen-reader.mjs'
import './app.css'

const PROSE = 'The ferry left the harbour a little after six, while the lamps along the pier were still lit. Nobody on deck said much. A dog slept against the warm side of the funnel, and the gulls kept pace with us as far as the breakwater. By the time the sun cleared the headland we could see the island, low and green, with one white house on its northern end. We tied up before eight and walked to the finish.'
const FIVE = 'First of five lines.\nSecond of five lines.\nThird of five lines.\nFourth of five lines.\nFifth of five lines.'
const FOUR = 'First of four lines.\nSecond of four lines.\nThird of four lines.\nFourth of four lines.'
const WIDE = 'This first line has thirty-eight chars.\nThis other line has thirty-eight too..\nA third line.\nA fourth line.\nA fifth line.'

const count = text => [...new Intl.Segmenter().segment(text)].length

function Post({ name, text, less, ellipsis, lang, width, ...options }) {
  const ref = useRef(null)
  const more = useMore(ref, options)
  return (
    <article aria-label={name}>
      <h2>{name}</h2>
      <div>
        <p ref={ref} {...more.getTextProps({ lang, style: { width } })}>{text}</p>
        <button {...more.getTriggerProps()}>{ellipsis && !more.endsSentence && '… '}Show more</button>
        {less && <button {...more.getCollapseTriggerProps()}>Show less</button>}
      </div>
    </article>
  )
}

export function App() {
  return (
    <main>
      <h1>use-more verification</h1>
      <Post name="Quick start" text={PROSE} lines={4} />
      <Post name="With less" text={PROSE} lines={3} less />
      <Post name="Auto placement" text={WIDE} lines={2} />
      <Post name="Forced below" text={FIVE} lines={2} placement="below" />
      <Post name="Max chars" text={PROSE} lines={10} maxChars={200} />
      <Post name="Max chars first line" text={PROSE} lines={10} maxChars={10} />
      <Post name="Short" text="Nothing to cut here." lines={3} />
      <Post name="Grace" text={FOUR} lines={3} placement="below" />
      <Post name="Past grace" text={FIVE} lines={3} placement="below" />
      {LINE_BREAKS.flatMap(({ name, lines, ...rest }) => {
        const limit = count(lines.slice(0, SHOWN).join('').trimEnd())
        const props = { ...rest, text: lines.join(''), lines: 10, ellipsis: true }
        return [
          <Post key={name} name={`${name}, limit at a line end`} {...props} maxChars={limit} />,
          <Post key={`${name} under`} name={`${name}, limit one under`} {...props} maxChars={limit - 1} />,
        ]
      })}
      {SCREEN_READER.map(({ name, lines }) => <Post key={name} name={name} text={lines.join('')} lines={READ_LINES} grace={0} lang="en" width="12ch" />)}
    </main>
  )
}
