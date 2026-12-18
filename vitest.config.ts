import { configDefaults, defineConfig } from 'vitest/config'

// refers_to/ holds sibling repos as git submodules (update = none); if one
// is initialized for reading, its own test suites must not run here.
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'refers_to/**']
  }
})
