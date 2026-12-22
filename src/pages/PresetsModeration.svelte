<script>
	import {navigate} from 'svelte-routing';
	import {fade} from 'svelte/transition';
	import ssrConfig from '../ssr-config';
	import {reeApi, presetsListUrl} from '../utils/reesabers';
	import Pager from '../components/Common/Pager.svelte';
	import Spinner from '../components/Common/Spinner.svelte';
	import FormattedDate from '../components/Common/FormattedDate.svelte';

	const ITEMS_PER_PAGE = 50;
	const actionNames = [
		'Removed preset',
		'Restored preset',
		'Deleted preset',
		'Edited preset',
		'Locked comments',
		'Unlocked comments',
		'Removed comment',
		'Restored comment',
	];

	document.body.classList.remove('slim');

	const listUrl = presetsListUrl();

	let page = 1;
	let entries = [];
	let totalItems = 0;
	let loading = true;
	let error = null;

	$: load(page);

	async function load(pageNumber) {
		loading = true;
		try {
			const result = await reeApi('GET', `reepresets/moderation?page=${pageNumber}&count=${ITEMS_PER_PAGE}`);
			entries = result.data;
			totalItems = result.metadata.total;
			error = null;
		} catch (e) {
			error = e.status === 401 ? 'Only moderators can see the log.' : e.message;
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>Presets moderation log / {ssrConfig.name}</title>
</svelte:head>

<section class="log-page" transition:fade|global>
	<a class="log-back" href={listUrl} on:click|preventDefault={() => navigate(listUrl)}><i class="fas fa-arrow-left"></i> All presets</a>
	<h1 class="log-title">Presets moderation log</h1>

	{#if loading && !entries.length}
		<div class="log-message"><Spinner /></div>
	{:else if error}
		<div class="log-message">{error}</div>
	{:else if !entries.length}
		<div class="log-message">Nothing moderated yet.</div>
	{:else}
		<div class="log-box content-box">
			<table class="log-table">
				<thead>
					<tr><th>When</th><th>Who</th><th>Action</th><th>Preset</th><th>Reason</th><th>Content</th></tr>
				</thead>
				<tbody>
					{#each entries as entry (entry.id)}
						<tr>
							<td class="log-nowrap"><FormattedDate date={entry.timeset} /></td>
							<td class="log-nowrap">
								{#if entry.actor}
									<a href="/u/{entry.actor.id}" on:click|preventDefault={() => navigate(`/u/${entry.actor.id}`)}
										>{entry.actor.name}</a>
								{/if}
							</td>
							<td class="log-nowrap">{actionNames[entry.action] ?? entry.action}</td>
							<td>
								{#if entry.presetName}
									<a
										href="/reepreset/{entry.presetId}"
										on:click|preventDefault={() => navigate(`/reepreset/${entry.presetId}`)}>{entry.presetName}</a>
								{:else}
									<span class="log-faded">#{entry.presetId} (deleted)</span>
								{/if}
							</td>
							<td>{entry.reason ?? ''}</td>
							<td class="log-snapshot" title={entry.snapshot}>{entry.snapshot ?? ''}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#if totalItems > ITEMS_PER_PAGE}
			<Pager
				currentPage={page - 1}
				itemsPerPage={ITEMS_PER_PAGE}
				{totalItems}
				itemsPerPageValues={null}
				on:page-changed={e => !e.detail.initial && Number.isFinite(e.detail.page) && (page = e.detail.page + 1)} />
		{/if}
	{/if}
</section>

<style>
	.log-page {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		max-width: 75em;
		margin: 0 auto;
		padding: 0.5em 10px 2em;
	}

	.log-back {
		align-self: flex-start;
		opacity: 0.75;
	}

	.log-title {
		margin: 0;
		font-size: 1.6em;
		font-weight: 700;
		text-transform: none;
	}

	.log-message {
		display: flex;
		justify-content: center;
		padding: 3em 1em;
		opacity: 0.8;
	}

	.log-box {
		overflow-x: auto;
		padding: 0.6em;
		border-radius: 12px;
		background: var(--foreground);
	}

	.log-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9em;
	}

	.log-table th,
	.log-table td {
		padding: 0.4em 0.6em;
		border-bottom: 1px solid color-mix(in srgb, var(--textColor, white) 8%, transparent);
		text-align: left;
		vertical-align: top;
	}

	.log-nowrap {
		white-space: nowrap;
	}

	.log-faded {
		opacity: 0.55;
	}

	.log-snapshot {
		max-width: 22em;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		opacity: 0.8;
	}
</style>
