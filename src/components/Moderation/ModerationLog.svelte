<script>
	import {navigate} from 'svelte-routing';
	import {logActionNames, areaName} from '../../utils/moderation';
	import FormattedDate from '../Common/FormattedDate.svelte';
	import ModerationPagedList from './ModerationPagedList.svelte';

	export let info;
</script>

<p class="mod-hint">
	Reports, restrictions and moderators. What happened to presets and their comments is in the
	<a href="/reepresets/moderation" on:click|preventDefault={() => navigate('/reepresets/moderation')}>presets moderation log</a>.
</p>

<ModerationPagedList url="moderation/log" perPage={50} empty="Nothing yet." let:items>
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
