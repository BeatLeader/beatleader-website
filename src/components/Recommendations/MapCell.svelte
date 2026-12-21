<script>
	import {navigate} from 'svelte-routing';
	import Difficulty from '../Song/Difficulty.svelte';

	export let map;
	export let stars = null;
	export let modifier = null;

	$: url = `/leaderboard/global/${map.leaderboardId}/1`;

	function open(e) {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		navigate(url);
	}
</script>

<div class="map">
	<img src={map.cover} alt="" width="40" height="40" loading="lazy" />
	<div class="info">
		<a href={url} title={map.name} on:click={open}>{map.name}</a>
		<div class="details">
			<Difficulty diff={{diff: map.difficultyName, type: map.modeName}} stars={stars ?? map.stars} starsSuffix="★" nameAndStars={true} />
			{#if modifier}<span class="modifier" title="With this speed modifier">{modifier}</span>{/if}
			{#if map.mapper}<span class="mapper">{map.mapper}</span>{/if}
		</div>
	</div>
</div>

<style>
	.map {
		display: flex;
		align-items: center;
		gap: 0.6em;
		min-width: 0;
	}

	img {
		flex: none;
		border-radius: 4px;
		object-fit: cover;
	}

	.info {
		min-width: 0;
	}

	a {
		display: block;
		overflow: hidden;
		font-weight: 600;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: inherit;
	}

	a:hover {
		text-decoration: underline;
	}

	.details {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.1em 0.6em;
		font-size: 0.8em;
	}

	.mapper {
		opacity: 0.6;
	}

	.modifier {
		padding: 0 0.4em;
		border-radius: 4px;
		font-weight: 600;
		background: color-mix(in srgb, var(--textColor, white) 15%, transparent);
	}
</style>
