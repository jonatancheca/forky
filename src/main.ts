import './style.css'
import { MousersApp } from './app'

const root = document.querySelector<HTMLElement>('#app')

if (!root) {
  throw new Error("No s'ha trobat el contenidor de l'aplicació.")
}

new MousersApp(root).mount()
