<script>
	import {navigate} from 'svelte-routing';
	import {errorText, useNotify} from '../../utils/notify';
	import {reeApi} from '../../utils/reesabers';
	import {reportStatusNames, areaName, TARGET_PRESET} from '../../utils/moderation';
	import FormattedDate from '../Common/FormattedDate.svelte';
	import ModerationPagedList from './ModerationPagedList.svelte';
	import RestrictDialog from './RestrictDialog.svelte';

	export let info;

	const statuses = [
		{id: 'open', label: 'Open'},
		{id: 'resolved', label: 'Resolved'},
		{id: 'dismissed', label: 'Dismissed'},
		{id: 'all', label: 'All'},
	];
	const actions = {
		hide: {
			prompt: 'Hide the preset from everyone but its owner and close its reports?',
			placeholder: 'Reason, shown to the owner',
			done: 'Hidden, closed',
		},
		dismiss: {
			prompt: 'Nothing to act on? Closes every open report on this.',
			placeholder: 'Note for the log (optional)',
			done: 'Dismissed',
		},
		resolve: {prompt: 'Handled? Closes every open report on this.', placeholder: 'Note for the log (optional)', done: 'Resolved'},
	};

	const notify = useNotify();

	let list;
	let status = 'open';
	let page = 1;
	let total = 0;
	let acting = null;
	let note = '';
	let busy = false;
	let restricting = null;

	function startActing(report, action) {
		acting = {report, action};
		note = '';
	}

	async function act() {
		const {report, action} = acting;
		busy = true;
		try {
			const resolution = note.trim() || null;
			if (action === 'hide' && report.target.type === TARGET_PRESET) {
				await reeApi('POST', `reepreset/${report.target.id}/moderation`, {action: 'remove', reason: resolution});
			}
			const result = await reeApi('POST', `moderation/report/${report.id}/resolve`, {dismiss: action === 'dismiss', resolution});
			notify(`${actions[action].done} ${result.closed} report${result.closed === 1 ? '' : 's'}`, 'success');
			acting = null;
			note = '';
			await list.reload();
		} catch (e) {
			notify(errorText(e));
		} finally {
			busy = false;
		}
	}

	function outcome(report) {
		const by = report.resolver ? `\u00a0by ${report.resolver.name}` : '';
		return `${reportStatusNames[report.status] ?? ''}${by}${report.resolution ? `: ${report.resolution}` : ''}`;
	}

	const reasonName = report =>
		info.reportTargets.find(t => t.type === report.target.type)?.reasons.find(r => r.reason === report.reason)?.name ?? 'Other';
</script>

<div class="mod-toolbar">
	{#each statuses as item}
		<button class="mod-chip" class:active={status === item.id} on:click={() => ((status = item.id), (page = 1))}>{item.label}</button>
	{/each}
	<span class="mod-count">{total} report{total === 1 ? '' : 's'}</span>
</div>

<ModerationPagedList
	bind:this={list}
	bind:page
	bind:total
	url="moderation/reports?status={status}"
	perPage={20}
	empty={status === 'open' ? 'No open reports. All clear!' : 'Nothing here.'}
	let:items>
	<div class="mod-list">
		{#each items as report (report.id)}
			{@const badge = !report.target.exists ? 'Deleted' : report.target.hidden ? 'Hidden' : null}
			<div class="report">
				<a
					class="report-target"
					href={report.target.link}
					on:click|preventDefault={() => report.target.link && navigate(report.target.link)}>
					<span class="report-image">
						{#if report.target.image}
							<img src={report.target.image} alt="" loading="lazy" />
						{:else}
							<i class="fas fa-flag"></i>
						{/if}
					</span>
					<span class="report-target-info">
						<span class="report-target-name">
							{report.target.name ?? report.snapshot ?? `#${report.target.id}`}
							{#if badge}<span class="mod-badge">{badge}</span>{/if}
						</span>
						<small>
							{areaName(info, report.area)}
							{#if report.targetOwner}· by {report.targetOwner.name}{/if}
							{#if report.status === 0 && report.openOnTarget > 1}· <b>{report.openOnTarget} open reports</b>{/if}
						</small>
					</span>
				</a>

				<div class="report-body">
					<div class="report-reason">
						<b>{reasonName(report)}</b>
						{#if report.details}<span class="report-details">{report.details}</span>{/if}
					</div>
					<small class="report-meta">
						{#if report.reporter}
							<a href="/u/{report.reporter.id}" on:click|preventDefault={() => navigate(`/u/${report.reporter.id}`)}
								>{report.reporter.name}</a>
						{/if}
						· <FormattedDate date={report.timeset} />
						{#if report.status !== 0}
							· {outcome(report)}
						{/if}
					</small>
				</div>

				{#if report.status === 0}
					<div class="report-actions">
						{#if report.target.type === TARGET_PRESET && report.target.exists && !report.target.hidden}
							<button class="mod-button danger" on:click={() => startActing(report, 'hide')}
								><i class="fas fa-eye-slash"></i> Hide preset</button>
						{/if}
						{#if report.targetOwner}
							<button class="mod-button" on:click={() => (restricting = report)}
								><i class="fas fa-user-lock"></i> Restrict author</button>
						{/if}
						<button class="mod-button" on:click={() => startActing(report, 'resolve')}
							><i class="fas fa-check"></i> Resolve</button>
						<button class="mod-button" on:click={() => startActing(report, 'dismiss')}
							><i class="fas fa-xmark"></i> Dismiss</button>
					</div>
				{/if}

				{#if acting?.report === report}
					<div class="report-confirm">
						<span>{actions[acting.action].prompt}</span>
						<input type="text" maxlength="500" bind:value={note} placeholder={actions[acting.action].placeholder} />
						<div class="report-confirm-buttons">
							<button class="mod-button primary" disabled={busy} on:click={act}>Confirm</button>
							<button class="mod-button" disabled={busy} on:click={() => (acting = null)}>Cancel</button>
						</div>
					</div>
				{/if}
			</div>
		{/each}
	</div>
</ModerationPagedList>

{#if restricting}
	<RestrictDialog
		player={restricting.targetOwner}
		reportId={restricting.id}
		on:done={() => (restricting = null)}
		on:cancel={() => (restricting = null)} />
{/if}

<style>
	.report {
		display: grid;
		grid-template-columns: minmax(12em, 18em) minmax(0, 1fr) auto;
		gap: 0.8em;
		align-items: center;
		padding: 0.6em;
		border-radius: 10px;
		background: color-mix(in srgb, var(--textColor, white) 4%, transparent);
	}

	.report-target {
		display: flex;
		align-items: center;
		gap: 0.6em;
		min-width: 0;
		color: inherit;
	}

	.report-image {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 5.4em;
		aspect-ratio: 16 / 9;
		border-radius: 6px;
		overflow: hidden;
		background: color-mix(in srgb, var(--textColor, white) 7%, transparent);
	}

	.report-image img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.report-target-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.report-target-name {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.report-target-info small,
	.report-meta {
		opacity: 0.7;
	}

	.report-body {
		display: flex;
		flex-direction: column;
		gap: 0.2em;
		min-width: 0;
	}

	.report-details {
		margin-left: 0.4em;
		overflow-wrap: anywhere;
	}

	.report-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.3em;
	}

	.report-confirm {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5em;
		padding-top: 0.5em;
		border-top: 1px solid color-mix(in srgb, var(--textColor, white) 8%, transparent);
	}

	.report-confirm input {
		flex: 1;
		min-width: 14em;
	}

	.report-confirm-buttons {
		display: flex;
		gap: 0.3em;
	}

	@media screen and (max-width: 900px) {
		.report {
			grid-template-columns: minmax(0, 1fr);
		}

		.report-actions {
			justify-content: flex-start;
		}
	}
</style>
