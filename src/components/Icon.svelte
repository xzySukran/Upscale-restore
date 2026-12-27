<script>
  let { name } = $props();
  const PATHS = {
    effects: 'M5 4h14v16H5zM5 8h2M5 12h2M5 16h2M17 8h2M17 12h2M17 16h2M9 4v16M15 4v16',
    adjust: 'M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1M13 5v4M7 10v4M15 15v4',
    crop: 'M7 2v15h15M2 7h15v15',
    brush: 'M20 4 10 14M8 14c-3 0-3 3-5 5 4 1 8 0 8-3a2 2 0 0 0-3-2z',
    heal: 'M9 4 20 15l-5 5L4 9zM10 12h.01M12 10h.01M12 14h.01M14 12h.01',
    color: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11zM12 20V3',
    light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
    object: 'M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 20v-3a5 5 0 0 1 10 0v3M14 20l7-3',
    layers: 'm12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
    full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', unfull: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
    swap: 'M4 5h7v14H4zM13 5h7v14h-7zM8 12h8M13.5 9.500 16 12l-2.500 2.500',
    motion: 'M3 8h7M2 12h6M3 16h7M12 7h9v10h-9z',
    music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
    polaroid: 'M4 3h16v18H4zM7 6h10v9H7z',
    export: 'M12 3v12M7 10l5 5 5-5M4 20h16',
    undo: 'M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm16 5 4 4-4 4M20 9H10a6 6 0 0 0 0 12h3',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  };
</script>
<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
