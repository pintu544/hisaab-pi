import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './style.css'

if (window.Pi) window.Pi.init({ version: '2.0', sandbox: import.meta.env.VITE_PI_SANDBOX === 'true' })

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
