import './style.css'
import { MousersApp } from './app'

const root = document.querySelector<HTMLElement>('#app')

if (!root) {
  throw new Error('No se encontró el contenedor de la aplicación.')
}

new MousersApp(root).mount()
