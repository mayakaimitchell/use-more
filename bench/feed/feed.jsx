import { useEffect, useRef, useState } from 'react'
import { useMore } from 'use-more'
import 'use-more/label.css'
import './feed.css'

function Post({ post, prepaint }) {
  const ref = useRef(null)
  const more = useMore(ref, { lines: 4 })
  const [liked, setLiked] = useState(false)
  return (
    <article className="post">
      <header>
        <div className="avatar" />
        <div>
          <h2>{post.author}</h2>
          <time>{post.time}</time>
        </div>
      </header>
      <div>
        <p ref={ref} {...more.getTextProps({ className: 'text' })}>{post.text}{post.link && <>{' '}<a href={post.link}>{post.link}</a></>}</p>
        <button {...more.getTriggerProps()}>Show more</button>
        {prepaint && more.script}
      </div>
      {post.photo && <div className="photo" />}
      <footer>
        <button type="button" aria-pressed={liked} onClick={() => setLiked(!liked)}>Like {post.likes + (liked ? 1 : 0)}</button>
        <button type="button">Reply</button>
        <button type="button">Share</button>
      </footer>
    </article>
  )
}

export function Feed({ posts, prepaint }) {
  useEffect(() => { performance.mark('hydrated') }, [])
  return <main>{posts.map(post => <Post key={post.id} post={post} prepaint={prepaint} />)}</main>
}
