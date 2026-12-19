export default defineAppConfig({
  ui: {
    // mane / bark are registered in app/assets/css/main.css, copied from
    // jaime (its app.config.ts is the canonical source).
    colors: {
      primary: 'mane',
      neutral: 'bark'
    },
    button: {
      compoundVariants: [{ color: 'primary', variant: 'solid', class: 'text-white' }]
    }
  }
})
