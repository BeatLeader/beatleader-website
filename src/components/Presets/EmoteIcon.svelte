<script>
	import {presetEmotes, loadPresetEmotes} from '../../utils/reesabers';

	export let id;
	export let size = '1.25em';

	loadPresetEmotes();

	$: emote = $presetEmotes.find(e => e.id === id);
</script>

{#if emote}
	<img class="emote-icon" style="--size: {size}" src={emote.image} alt={emote.name} title={emote.name} loading="lazy" />
{/if}

<style>
	.emote-icon {
		width: var(--size);
		height: var(--size);
		object-fit: contain;
		vertical-align: middle;
	}
</style>
