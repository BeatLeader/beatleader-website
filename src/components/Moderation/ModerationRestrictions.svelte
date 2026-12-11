<script>
	import {navigate} from 'svelte-routing';
	import {errorText, useNotify} from '../../utils/notify';
	import {reeApi} from '../../utils/reesabers';
	import {restrictionName} from '../../utils/moderation';
	import FormattedDate from '../Common/FormattedDate.svelte';
	import ModerationPagedList from './ModerationPagedList.svelte';
	import RestrictDialog from './RestrictDialog.svelte';

	export let info;

	const notify = useNotify();

	let list;
	let active = true;
	let page = 1;
	let total = 0;
	let restricting = false;
	let busy = false;

	async function lift(restriction) {
		busy = true;
		try {
			await reeApi('DELETE', `moderation/restriction/${restriction.id}`);
			notify('Restriction lifted', 'success');
			await list.reload();
		} catch (e) {
			notify(errorText(e));
		} finally {
			busy = false;
		}
	}
</script>

<div class="mod-toolbar">
	<button class="mod-chip" class:active on:click={() => ((active = true), (page = 1))}>Active</button>
	<button class="mod-chip" class:active={!active} on:click={() => ((active = false), (page = 1))}>All, with past ones</button>
	<span class="mod-count">{total} restriction{total === 1 ? '' : 's'}</span>
	<button class="mod-button primary mod-toolbar-end" on:click={() => (restricting = true)}
		><i class="fas fa-user-lock"></i> Restrict a player</button>
</div>

<ModerationPagedList
	bind:this={list}
	bind:page
	bind:total
	url="moderation/restrictions?active={active}"
	perPage={20}
	empty="Nobody is restricted."
	let:items>
	<div class="mod-table-box">
		<table class="mod-table">
			<thead>
				<tr><th>Player</th><th>Can't</th><th>Reason</th><th>By</th><th>Since</th><th>Until</th><th></th></tr>
			</thead>
			<tbody>
				{#each items as restriction (restriction.id)}
					{@const lifter = restriction.liftedBy}
					<tr class:mod-faded={!restriction.active}>
						<td class="mod-nowrap">
							{#if restriction.player}
								<a href="/u/{restriction.player.id}" on:click|preventDefault={() => navigate(`/u/${restriction.player.id}`)}
									>{restriction.player.name}</a>
							{/if}
						</td>
						<td class="mod-nowrap">{restrictionName(info, restriction.type)}</td>
						<td>{restriction.reason ?? ''}</td>
						<td class="mod-nowrap">{restriction.actor?.name ?? ''}</td>
						<td class="mod-nowrap"><FormattedDate date={restriction.timeset} /></td>
						<td class="mod-nowrap">
							{#if restriction.liftedTimeset}
								Lifted <FormattedDate date={restriction.liftedTimeset} />{#if lifter}&nbsp;by {lifter.name}{/if}
							{:else if restriction.expiresAt}
								<FormattedDate date={restriction.expiresAt} />
							{:else}
								Permanent
							{/if}
						</td>
						<td>
							{#if restriction.active}
								<button class="mod-button" disabled={busy} on:click={() => lift(restriction)}>Lift</button>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</ModerationPagedList>

{#if restricting}
	<RestrictDialog on:done={() => ((restricting = false), list.reload())} on:cancel={() => (restricting = false)} />
{/if}
