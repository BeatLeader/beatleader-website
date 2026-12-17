<script>
	import {navigate} from 'svelte-routing';
	import {errorText, useNotify} from '../../utils/notify';
	import {reeApi} from '../../utils/reesabers';
	import {debounce} from '../../utils/debounce';
	import FormattedDate from '../Common/FormattedDate.svelte';
	import ModerationPagedList from './ModerationPagedList.svelte';

	const notify = useNotify();

	let list;
	let page = 1;
	let total = 0;
	let open = true;
	let search = '';
	let confirming = null;
	let restoring = null;

	const onSearch = debounce(e => {
		search = e.target.value.trim();
		page = 1;
	}, 350);

	$: url = `moderation/clandeletions?restored=${!open}${search ? `&search=${encodeURIComponent(search)}` : ''}`;

	async function restore(deletion) {
		restoring = deletion.id;
		try {
			const result = await reeApi('POST', `moderation/clandeletion/${deletion.id}/restore`);
			let text = `[${result.tag}] is back with ${result.members} member${result.members === 1 ? '' : 's'}`;
			if (result.invited) text += `, ${result.invited} invited (no room for another clan)`;
			if (result.missing) text += `, ${result.missing} profile${result.missing === 1 ? '' : 's'} gone`;
			notify(text, 'success');
			confirming = null;
			await list.reload();
		} catch (e) {
			notify(errorText(e));
		} finally {
			restoring = null;
		}
	}
</script>

<p class="mod-hint">
	Clans deleted by their leaders, moderators or admins. Restoring brings back the members who still have room for another clan (the rest
	get an invite), managers, featured playlists, invites, history and updates. Captures and rankings are recalculated over the next
	minutes.
</p>

<div class="mod-toolbar">
	<button class="mod-chip" class:active={open} on:click={() => ((open = true), (page = 1))}>Not restored</button>
	<button class="mod-chip" class:active={!open} on:click={() => ((open = false), (page = 1))}>All</button>
	<span class="mod-count">{total} clan{total === 1 ? '' : 's'}</span>
	<input class="mod-toolbar-end search" type="text" placeholder="Tag, name or player id" on:input={onSearch} />
</div>

<ModerationPagedList bind:this={list} bind:page bind:total {url} perPage={20} empty="No deleted clans." let:items>
	<div class="mod-table-box">
		<table class="mod-table">
			<thead>
				<tr><th>Deleted</th><th>Clan</th><th>Leader</th><th>Members</th><th>By</th><th>Reason</th><th></th></tr>
			</thead>
			<tbody>
				{#each items as deletion (deletion.id)}
					<tr class:mod-faded={deletion.restoredTimeset}>
						<td class="mod-nowrap"><FormattedDate date={deletion.timeset} /></td>
						<td>
							<div class="clan">
								{#if deletion.icon}
									<img class="clan-icon" src={deletion.icon} alt="" loading="lazy" />
								{/if}
								<span><b>[{deletion.tag}]</b> {deletion.name}</span>
							</div>
						</td>
						<td class="mod-nowrap">
							{#if deletion.leader}
								<a href="/u/{deletion.leader.id}" on:click|preventDefault={() => navigate(`/u/${deletion.leader.id}`)}
									>{deletion.leader.name}</a>
							{:else}
								<span class="mod-faded">{deletion.leaderId}</span>
							{/if}
						</td>
						<td>{deletion.playersCount}</td>
						<td class="mod-nowrap">
							{#if deletion.deletedBy}
								{deletion.deletedBy.id === deletion.leaderId ? 'Leader' : deletion.deletedBy.name}
							{/if}
						</td>
						<td>{deletion.reason ?? ''}</td>
						<td class="mod-nowrap">
							{#if deletion.restoredTimeset}
								Restored
								{#if deletion.restoredBy}by {deletion.restoredBy.name}{/if}
								<FormattedDate date={deletion.restoredTimeset} />
							{:else if deletion.conflict}
								<span class="conflict" title="Restoring needs this sorted out first">{deletion.conflict}</span>
							{:else if confirming === deletion.id}
								<button class="mod-button primary" disabled={restoring === deletion.id} on:click={() => restore(deletion)}>
									<i class="fas fa-trash-arrow-up"></i>
									{restoring === deletion.id ? 'Restoring...' : `Restore [${deletion.tag}]`}
								</button>
								<button class="mod-button" disabled={restoring === deletion.id} on:click={() => (confirming = null)}
									>Cancel</button>
							{:else}
								<button class="mod-button" on:click={() => (confirming = deletion.id)}
									><i class="fas fa-trash-arrow-up"></i> Restore</button>
							{/if}
						</td>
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

	.search {
		min-width: 14em;
	}

	.clan {
		display: flex;
		align-items: center;
		gap: 0.5em;
	}

	.clan-icon {
		width: 1.8em;
		height: 1.8em;
		border-radius: 4px;
		object-fit: cover;
	}

	.conflict {
		font-size: 0.85em;
		color: #f0a35e;
		white-space: normal;
	}
</style>
