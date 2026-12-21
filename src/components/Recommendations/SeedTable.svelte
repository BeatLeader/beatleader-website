<script>
	import {createEventDispatcher} from 'svelte';
	import {formatNumber} from '../../utils/format';
	import MapCell from './MapCell.svelte';

	const dispatch = createEventDispatcher();

	// {map, play}: the play is null on a map the player hasn't played
	export let rows;
	export let selected;
	export let removable = false;
</script>

<table>
	<thead>
		<tr>
			<th class="check"></th>
			<th>Map</th>
			<th class="numeric">Acc</th>
			<th class="numeric">pp</th>
			{#if removable}<th></th>{/if}
		</tr>
	</thead>
	<tbody>
		{#each rows as { map, play } (map.leaderboardId)}
			<tr>
				<td class="check">
					<input
						type="checkbox"
						aria-label="Use {map.name} as a seed"
						checked={selected.has(map.leaderboardId)}
						on:change={() => dispatch('toggle', map.leaderboardId)} />
				</td>
				<td class="map"><MapCell {map} stars={play?.stars} modifier={play?.modifier} /></td>
				{#if play}
					<td class="numeric">{formatNumber(play.accuracy * 100)}%</td>
					<td class="numeric">{formatNumber(play.pp, 0)}</td>
				{:else}
					<td class="numeric muted" colspan="2">Not played</td>
				{/if}
				{#if removable}
					<td class="numeric">
						<button type="button" title="Remove" aria-label="Remove {map.name}" on:click={() => dispatch('remove', map.leaderboardId)}>
							<i class="fas fa-xmark"></i>
						</button>
					</td>
				{/if}
			</tr>
		{/each}
	</tbody>
</table>

<style>
	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}

	th {
		text-align: left;
		font-size: 0.85em;
		opacity: 0.7;
	}

	th,
	td {
		padding: 0.35em 0.4em;
		border-bottom: 1px solid color-mix(in srgb, var(--textColor, white) 10%, transparent);
		vertical-align: middle;
	}

	.check {
		width: 2em;
	}

	.numeric {
		width: 4.8em;
		text-align: right;
		white-space: nowrap;
	}

	th:last-child:not(.numeric) {
		width: 2.5em;
	}

	.muted {
		opacity: 0.6;
	}

	input {
		cursor: pointer;
		accent-color: var(--beatleader-primary);
	}

	button {
		padding: 0.2em 0.4em;
		border: none;
		border-radius: 4px;
		background: none;
		color: inherit;
		opacity: 0.6;
		cursor: pointer;
	}

	button:hover {
		opacity: 1;
	}
</style>
