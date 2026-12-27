<script>
  let { label, value = $bindable(), min = -100, max = 100, step = 1, neutral = 0, unit = '', track } = $props();
  const id = $props.id();
  const fill = $derived((value - min) / (max - min));
  const zero = $derived((Math.min(max, Math.max(min, neutral)) - min) / (max - min));
</script>

<div class={['slider', value !== neutral && 'changed', track && 'tinted']}>
  <label for={id}>{label}</label>
  <button type="button" class="value" title="Kembalikan ke {neutral}" aria-label="{label} {value}{unit}, kembalikan ke {neutral}" onclick={() => value = neutral}>{value}{unit}</button>
  <input {id} type="range" {min} {max} {step} bind:value ondblclick={() => value = neutral}
    style:--from="{Math.min(fill, zero) * 100}%" style:--to="{Math.max(fill, zero) * 100}%" style:--track={track}>
</div>
