<script>
  // ikon SVG satu warna (currentColor) untuk Habisin!, dari Neon. Disisipkan inline supaya warnanya ikut CSS.
  const ICONS = import.meta.glob('../assets/habis/*.svg', { eager: true, query: '?raw', import: 'default' })
  let { name, class: cls = 'size-5' } = $props()
  let svg = $derived(ICONS[`../assets/habis/${name}.svg`] ?? '')
</script>

<span class="inline-block shrink-0 align-[-0.15em] [&>svg]:block [&>svg]:size-full {cls}" aria-hidden="true">{@html svg}</span>
