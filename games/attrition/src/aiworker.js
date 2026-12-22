// The built-in AI's seat in the browser: a Web Worker that gets its side's
// view each round and answers with an order (src/ai.js). It keeps its
// memory between rounds; it never sees anything but the view.
import { aiOrder, aiMemory } from './ai.js'

let memory = aiMemory()
onmessage = ({ data }) => {
  if (data.level) { memory = aiMemory(data.level); return } // a new match, at this difficulty
  const { view, ask } = data
  postMessage({ ask, order: aiOrder(view, memory) })
}
