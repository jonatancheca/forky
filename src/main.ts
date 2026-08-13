import './style.css'
import { MousersApp } from './app'
import { registerPwa } from './pwa'

const root = document.querySelector<HTMLElement>('#app')

if (!root) {
  throw new Error("No s'ha trobat el contenidor de l'aplicació.")
}

new MousersApp(root).mount()
registerPwa()
