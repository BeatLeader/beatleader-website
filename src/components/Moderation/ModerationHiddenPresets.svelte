<script>
	import PresetCard from '../Presets/PresetCard.svelte';
	import ModerationPagedList from './ModerationPagedList.svelte';
</script>

<p class="mod-hint">Presets moderators took down. Only their owners and moderators can open them, restore one from its page.</p>

<ModerationPagedList url="reepresets?removed=true&sort=new" perPage={24} empty="No hidden presets." let:items>
	<div class="hidden-grid">
		{#each items as preset (preset.id)}
			<PresetCard {preset} />
		{/each}
	</div>
</ModerationPagedList>

<style>
	.hidden-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(15em, 100%), 1fr));
		gap: 1em;
	}

	.mod-hint {
		margin: 0 0 0.8em;
		opacity: 0.7;
	}
</style>
