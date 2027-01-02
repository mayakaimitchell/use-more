import { createRoot, hydrateRoot } from 'react-dom/client'
import { Page } from './app.jsx'

const root = document.getElementById('root'), { page } = root.dataset
if (root.firstChild) hydrateRoot(root, <Page name={page} />)
else createRoot(root).render(<Page name={page} />)
