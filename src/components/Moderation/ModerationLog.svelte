<script>
	import {navigate} from 'svelte-routing';
	import {logActionNames, areaName, AREA_PRESETS} from '../../utils/moderation';
	import FormattedDate from '../Common/FormattedDate.svelte';
	import ModerationPagedList from './ModerationPagedList.svelte';

	export let info;

	let area = null;
	let page = 1;

	$: logAreas = info.areas.filter(a => info.logAreas?.includes(a.area));
	$: url = area != null ? `moderation/log?area=${area}` : 'moderation/log';
</script>

<p class="mod-hint">
	What staff did in your areas: reports, restrictions, edits of other players' profiles, clans, playlists and map covers, clan deletions
	and restores, role changes, and every use of the staff tools you hold, bans included.
	{#if info.logAreas?.includes(AREA_PRESETS)}
		What happened to presets and their comments is in the
		<a href="/reepresets/moderation" on:click|preventDefault={() => navigate('/reepresets/moderation')}>presets moderation log</a>.
	{/if}
</p>

{#if logAreas.length > 1}
	<div class="mod-toolbar">
		<button class="mod-chip" class:active={area == null} on:click={() => ((area = null), (page = 1))}>All areas</button>
		{#each logAreas as item (item.area)}
			<button class="mod-chip" class:active={area === item.area} on:click={() => ((area = item.area), (page = 1))}
				>{item.name}</button>
		{/each}
	</div>
{/if}

<ModerationPagedList {url} bind:page perPage={50} empty="Nothing yet." let:items>
	<div class="mod-table-box">
		<table class="mod-table">
			<thead>
				<tr><th>When</th><th>Who</th><th>Action</th><th>Player</th><th>Details</th><th>Reason</th></tr>
			</thead>
			<tbody>
				{#each items as entry (entry.id)}
					<tr>
						<td class="mod-nowrap"><FormattedDate date={entry.timeset} /></td>
						<td class="mod-nowrap">{entry.actor?.name ?? ''}</td>
						<td class="mod-nowrap"
							>{logActionNames[entry.action] ?? entry.action}
							<small class="mod-faded">{areaName(info, entry.area)}</small></td>
						<td class="mod-nowrap">
							{#if entry.player}
								<a href="/u/{entry.player.id}" on:click|preventDefault={() => navigate(`/u/${entry.player.id}`)}
									>{entry.player.name}</a>
							{/if}
						</td>
						<td>{entry.details ?? ''}</td>
						<td>{entry.reason ?? ''}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</ModerationPagedList>

<style>
	.mod-hint {
		margin: 0 0 0.6em;
		opacity: 0.7;
	}
</style>
