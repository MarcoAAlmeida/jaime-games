export default defineAppConfig({
  ui: {
    // pine / graphite are registered in app/assets/css/main.css's @theme
    // block from design/tokens/palette.css — copied verbatim from jaime
    // to keep the two apps visually one family. See jaime's
    // app/app.config.ts for the canonical source.
    colors: {
      primary: 'pine',
      neutral: 'graphite'
    }
  }
})
