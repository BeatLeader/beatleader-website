<script>
	import {navigate} from 'svelte-routing';
	import {debounce} from '../../utils/debounce';
	import {errorText, useNotify} from '../../utils/notify';
	import {commentLink, reeApi} from '../../utils/reesabers';
	import {findPlayer, RESTRICTION_COMMENT} from '../../utils/moderation';
	import FormattedDate from '../Common/FormattedDate.svelte';
	import Markdown from '../Presets/Markdown.svelte';
	import ModerationPagedList from './ModerationPagedList.svelte';
	import RestrictDialog from './RestrictDialog.svelte';

	const SEEN_KEY = 'moderationCommentsSeen';
	const SEARCH_DELAY = 400;
	const filters = [
		{id: 'all', label: 'All'},
		{id: 'removed', label: 'Removed'},
	];

	const notify = useNotify();
	const seenBefore = Number(localStorage.getItem(SEEN_KEY)) || 0;

	let list;
	let filter = 'all';
	let page = 1;
	let total = 0;
	let searchInput = '';
	let search = '';
	let playerInput = '';
	let player = null;
	let preset = null;
	let removing = null;
	let reason = '';
	let busy = false;
	let restricting = null;

	$: url = `reepresets/comments?${new URLSearchParams({
		filter,
		...(search && {search}),
		...(player && {playerId: player.id}),
		...(preset && {presetId: preset.id}),
	})}`;
	$: unfiltered = filter === 'all' && !search && !player && !preset;
	$: filter, search, player, preset, (page = 1);

	const threadLink = comment => commentLink(comment.presetId, comment.id);
	const applySearch = () => (search = searchInput.trim());
	const onSearchInput = debounce(applySearch, SEARCH_DELAY);

	async function applyPlayer() {
		if (!playerInput.trim()) return;
		try {
			const found = await findPlayer(playerInput);
			if (!found) {
				notify('No player found');
				return;
			}
			player = found;
			playerInput = '';
		} catch (e) {
			notify(errorText(e));
		}
	}

	function onLoaded(e) {
		if (!unfiltered || e.detail.page !== 1) return;
		const newest = Math.max(0, ...e.detail.items.map(comment => comment.id));
		if (newest > (Number(localStorage.getItem(SEEN_KEY)) || 0)) localStorage.setItem(SEEN_KEY, String(newest));
	}

	function openThread(e, comment) {
		if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		navigate(threadLink(comment));
	}

	function startRemoving(comment) {
		removing = comment.id;
		reason = '';
	}

	async function act(task) {
		busy = true;
		try {
			await task();
			await list.reload();
		} catch (e) {
			notify(errorText(e));
		} finally {
			busy = false;
		}
	}

	const remove = comment =>
		act(async () => {
			const note = reason.trim();
			await reeApi('DELETE', `reepreset/comment/${comment.id}${note ? `?reason=${encodeURIComponent(note)}` : ''}`);
			removing = null;
			reason = '';
		});

	const restore = comment => act(() => reeApi('POST', `reepreset/comment/${comment.id}/restore`));
</script>

<p class="mod-hint">
	Every preset's comments, newest first. Comments their authors deleted aren't listed. Removing one hides it from everyone but moderators
	and the preset owner, the reason goes to the log.
</p>

<div class="mod-toolbar">
	{#each filters as item}
		<button class="mod-chip" class:active={filter === item.id} on:click={() => (filter = item.id)}>{item.label}</button>
	{/each}
	{#if player}
		<button class="mod-chip active feed-filter" title="Show everyone's comments" on:click={() => (player = null)}
			><i class="fas fa-user"></i>{player.name}<i class="fas fa-xmark"></i></button>
	{/if}
	{#if preset}
		<button class="mod-chip active feed-filter" title="Show comments on every preset" on:click={() => (preset = null)}
			><i class="fas fa-palette"></i>{preset.name}<i class="fas fa-xmark"></i></button>
	{/if}
	<span class="mod-count">{total} comment{total === 1 ? '' : 's'}</span>
	<div class="mod-toolbar-end feed-inputs">
		<input
			type="text"
			placeholder="Search the text"
			bind:value={searchInput}
			on:input={onSearchInput}
			on:keydown={e => e.key === 'Enter' && applySearch()} />
		<input
			type="text"
			placeholder="Player id or profile link"
			bind:value={playerInput}
			on:keydown={e => e.key === 'Enter' && applyPlayer()} />
	</div>
</div>

<ModerationPagedList
	bind:this={list}
	bind:page
	bind:total
	{url}
	perPage={30}
	empty={unfiltered ? 'No comments yet.' : 'No comments match.'}
	on:loaded={onLoaded}
	let:items>
	<div class="mod-list">
		{#each items as comment (comment.id)}
			<div class="feed-item" class:removed={comment.removed}>
				<div class="feed-header">
					{#if comment.player}
						{#if comment.player.avatar}<img class="feed-avatar" src={comment.player.avatar} alt="" loading="lazy" />{/if}
						<a
							class="feed-author"
							href="/u/{comment.player.id}"
							on:click|preventDefault={() => navigate(`/u/${comment.player.id}`)}>{comment.player.name}</a>
						{#if comment.player.id === comment.presetOwnerId}<span class="feed-op" title="Preset author">OP</span>{/if}
					{/if}
					<span class="mod-faded">
						{#if comment.replyTo}replied to <b>{comment.replyTo.name}</b> on{:else}on{/if}
					</span>
					<a
						class="feed-preset"
						href="/reepreset/{comment.presetId}"
						on:click|preventDefault={() => navigate(`/reepreset/${comment.presetId}`)}
						>{comment.presetName ?? `#${comment.presetId}`}</a>
					{#if comment.presetHidden}<span class="mod-badge muted">Hidden preset</span>{/if}
					<span class="mod-faded mod-nowrap">
						· <FormattedDate date={comment.timeset} />{#if comment.editTimeset}&nbsp;(edited){/if}
					</span>
					{#if comment.removed}<span class="mod-badge">Removed</span>{/if}
					{#if seenBefore && comment.id > seenBefore}<span class="mod-badge new">New</span>{/if}
					<span class="feed-score" title="{comment.upvotes} up, {comment.downvotes} down">
						<i class="fas fa-arrow-up"></i>{comment.upvotes - comment.downvotes}
					</span>
				</div>

				<div class="feed-body"><Markdown text={comment.value} /></div>

				<div class="feed-actions">
					<a class="mod-button" href={threadLink(comment)} on:click={e => openThread(e, comment)}
						><i class="fas fa-comments"></i> In thread</a>
					{#if comment.removed}
						<button class="mod-button" disabled={busy} on:click={() => restore(comment)}
							><i class="fas fa-rotate-left"></i> Restore</button>
					{:else}
						<button class="mod-button danger" disabled={busy} on:click={() => startRemoving(comment)}
							><i class="fas fa-ban"></i> Remove</button>
					{/if}
					{#if comment.player}
						<button class="mod-button" title="Stop this player from commenting" on:click={() => (restricting = comment.player)}
							><i class="fas fa-user-lock"></i> Restrict</button>
						{#if player?.id !== comment.player.id}
							<button
								class="mod-button"
								title="Only {comment.player.name}'s comments"
								on:click={() => (player = comment.player)}><i class="fas fa-filter"></i> Their comments</button>
						{/if}
					{/if}
					{#if preset?.id !== comment.presetId}
						<button
							class="mod-button"
							title="Only comments on {comment.presetName}"
							on:click={() => (preset = {id: comment.presetId, name: comment.presetName ?? `#${comment.presetId}`})}
							><i class="fas fa-filter"></i> This preset</button>
					{/if}
				</div>

				{#if removing === comment.id}
					<div class="feed-confirm">
						<input
							type="text"
							maxlength="500"
							placeholder="Reason (optional, for the moderation log)"
							bind:value={reason}
							on:keydown={e => e.key === 'Enter' && remove(comment)} />
						<button class="mod-button danger" disabled={busy} on:click={() => remove(comment)}>Remove</button>
						<button class="mod-button" disabled={busy} on:click={() => (removing = null)}>Cancel</button>
					</div>
				{/if}
			</div>
		{/each}
	</div>
</ModerationPagedList>

{#if restricting}
	<RestrictDialog
		player={restricting}
		types={[RESTRICTION_COMMENT]}
		on:done={() => (restricting = null)}
		on:cancel={() => (restricting = null)} />
{/if}

<style>
	.mod-hint {
		margin: 0 0 0.3em;
		opacity: 0.7;
	}

	.feed-filter {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
	}

	.feed-filter .fa-xmark {
		opacity: 0.7;
	}

	.feed-inputs {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35em;
	}

	.feed-inputs input {
		width: 13em;
	}

	.feed-item {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		padding: 0.6em 0.8em;
		border-left: 3px solid transparent;
		border-radius: 10px;
		background: color-mix(in srgb, var(--textColor, white) 4%, transparent);
	}

	.feed-item.removed {
		border-left-color: #e67e22;
	}

	.feed-item.removed .feed-body {
		opacity: 0.6;
	}

	.feed-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35em;
		font-size: 0.88em;
	}

	.feed-avatar {
		width: 1.6em;
		height: 1.6em;
		border-radius: 50%;
		object-fit: cover;
	}

	.feed-author,
	.feed-preset {
		font-weight: 600;
		color: inherit;
	}

	.feed-preset {
		color: color-mix(in srgb, var(--beatleader-primary) 45%, var(--textColor, white));
	}

	.feed-op {
		padding: 0 0.35em;
		border-radius: 4px;
		background: var(--beatleader-primary);
		color: #fff;
		font-size: 0.8em;
		font-weight: 700;
	}

	.mod-badge.muted {
		background: color-mix(in srgb, var(--textColor, white) 18%, transparent);
	}

	.mod-badge.new {
		background: var(--beatleader-primary);
	}

	.feed-score {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		margin-left: auto;
		font-weight: 700;
		opacity: 0.65;
	}

	.feed-score i {
		font-size: 0.8em;
	}

	.feed-actions,
	.feed-confirm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.3em;
		font-size: 0.85em;
	}

	.feed-actions a.mod-button:hover {
		text-decoration: none;
	}

	.feed-confirm input {
		flex: 1;
		min-width: 12em;
	}
</style>
