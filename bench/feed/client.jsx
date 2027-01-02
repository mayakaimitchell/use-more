import { hydrateRoot } from 'react-dom/client'
import { Feed } from './feed.jsx'

const { posts } = JSON.parse(document.getElementById('data').textContent)
hydrateRoot(document.getElementById('root'), <Feed posts={posts} prepaint={Boolean(window.__useMore)} />)
