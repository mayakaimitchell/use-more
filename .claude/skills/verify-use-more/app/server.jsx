import { renderToString } from 'react-dom/server'
import { App } from './app.jsx'

process.stdout.write(`<!doctype html><html lang="en"><meta charset="utf-8"><title>use-more verification</title><link rel="stylesheet" href="client.css"><div id="root">${renderToString(<App />)}</div><script src="client.js"></script></html>`)
