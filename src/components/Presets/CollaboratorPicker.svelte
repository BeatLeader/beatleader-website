<script>
	import {debounce} from '../../utils/debounce';
	import {searchPlayers} from '../../utils/reesabers';
	import Spinner from '../Common/Spinner.svelte';

	export let value = [];
	export let ownerId = null;
	export let limit = 10;
	export let disabled = false;

	const SHOWN = 6;

	let query = '';
	let results = [];
	let open = false;
	let loading = false;
	let active = -1;
	let requestId = 0;

	$: full = value.length >= limit;

	const status = item =>
		item.added
			? {label: 'Gets an invite', title: "They'll find it in their My presets to accept or decline"}
			: item.pending
				? {label: 'Invited', title: "Hasn't answered yet"}
				: {label: 'Co-author', title: 'Listed among the authors'};

	const searchLater = debounce(search, 250);

	async function search(text) {
		const id = ++requestId;
		const term = text.trim();
		if (term.length < 2) {
			results = [];
			loading = false;
			return;
		}

		let found = [];
		try {
			const players = await searchPlayers(term, SHOWN + value.length + 1);
			const taken = new Set([ownerId, ...value.map(item => item.player.id)]);
			found = players.filter(p => !taken.has(p.id)).slice(0, SHOWN);
		} catch {}
		if (id !== requestId) return;
		results = found;
		active = results.length ? 0 : -1;
		loading = false;
	}

	function onInput(e) {
		query = e.target.value;
		open = true;
		if (query.trim().length >= 2) loading = true;
		searchLater(query);
	}

	function pick(player) {
		value = [
			...value,
			{player: {id: player.id, name: player.name, avatar: player.avatar, country: player.country}, pending: true, added: true},
		];
		query = '';
		results = [];
		open = false;
	}

	function remove(item) {
		value = value.filter(other => other !== item);
	}

	function onKeydown(e) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			if (!results.length) return;
			e.preventDefault();
			open = true;
			active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
		} else if (e.key === 'Enter' && open && results[active]) {
			e.preventDefault();
			pick(results[active]);
		} else if (e.key === 'Escape') {
			open = false;
		}
	}
</script>

{#if value.length}
	<div class="collaborators">
		{#each value as item (item.player.id)}
			{@const state = status(item)}
			<div class="collaborator">
				{#if item.player.avatar}<img class="avatar" src={item.player.avatar} alt="" loading="lazy" />{/if}
				<a class="name" href="/u/{item.player.id}" target="_blank" rel="noopener" title="Open the profile in a new tab"
					>{item.player.name}</a>
				<span class="state" class:accepted={!item.pending} title={state.title}>{state.label}</span>
				<button
					type="button"
					class="remove"
					title={item.added ? "Don't invite" : item.pending ? 'Take the invite back' : 'Remove from the authors'}
					aria-label="Remove {item.player.name}"
					{disabled}
					on:click={() => remove(item)}><i class="fas fa-xmark"></i></button>
			</div>
		{/each}
	</div>
{/if}

{#if !full}
	<div class="picker">
		<div class="search">
			<i class="fas fa-user-plus"></i>
			<input
				type="text"
				value={query}
				placeholder="Search players by name or profile ID"
				role="combobox"
				aria-label="Invite a co-author"
				aria-expanded={open && results.length > 0}
				aria-autocomplete="list"
				aria-controls="collaborator-picker-results"
				{disabled}
				on:input={onInput}
				on:keydown={onKeydown}
				on:focus={() => (open = true)}
				on:blur={() => (open = false)} />
			{#if loading}<span class="loading"><Spinner /></span>{/if}
		</div>
		{#if open && query.trim().length >= 2}
			<div class="results" id="collaborator-picker-results" role="listbox">
				{#each results as player, index (player.id)}
					<button
						type="button"
						class="result"
						class:active={index === active}
						role="option"
						aria-selected={index === active}
						on:mouseenter={() => (active = index)}
						on:mousedown|preventDefault={() => pick(player)}>
						<img class="avatar" src={player.avatar} alt="" loading="lazy" />
						<span class="name">{player.name}</span>
						<i class="fas fa-plus"></i>
					</button>
				{:else}
					{#if !loading}<div class="empty">No players found</div>{/if}
				{/each}
			</div>
		{/if}
	</div>
{/if}

<style>
	.collaborators {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
	}

	.collaborator,
	.result {
		display: flex;
		align-items: center;
		gap: 0.6em;
		padding: 0.3em 0.4em 0.3em 0.35em;
		border-radius: 8px;
		color: inherit;
		font: inherit;
		text-align: left;
	}

	.collaborator {
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
	}

	.avatar {
		flex: none;
		width: 1.8em;
		height: 1.8em;
		border-radius: 50%;
		object-fit: cover;
	}

	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-weight: 600;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: inherit;
	}

	a.name:hover {
		text-decoration: underline;
	}

	.state {
		flex: none;
		padding: 0.1em 0.55em;
		border-radius: 1em;
		font-size: 0.75em;
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
		color: color-mix(in srgb, var(--textColor, white) 75%, transparent);
	}

	.state.accepted {
		background: rgb(66 177 41 / 25%);
		color: inherit;
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.remove {
		flex: none;
		padding: 0.2em 0.4em;
		border: none;
		border-radius: 4px;
		background: none;
		color: inherit;
		opacity: 0.6;
		cursor: pointer;
	}

	.remove:hover:not(:disabled) {
		opacity: 1;
		background: color-mix(in srgb, var(--textColor, white) 8%, transparent);
	}

	.picker {
		position: relative;
	}

	.search {
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
	}

	.search:focus-within {
		border-color: var(--beatleader-primary);
	}

	.search > i {
		opacity: 0.5;
	}

	.search input {
		flex: 1;
		min-width: 0;
		padding: 0.5em 0;
		border: none;
		outline: none;
		background: none;
		color: inherit;
		font: inherit;
	}

	.search input::placeholder {
		color: inherit;
		opacity: 0.4;
	}

	.loading {
		display: flex;
		font-size: 0.6em;
	}

	.results {
		position: absolute;
		top: calc(100% + 0.3em);
		left: 0;
		right: 0;
		z-index: 20;
		display: flex;
		flex-direction: column;
		max-height: 22em;
		padding: 0.3em;
		overflow-y: auto;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: var(--presets-popup, rgb(26 26 26));
		box-shadow: 0 6px 20px rgb(0 0 0 / 50%);
	}

	.result {
		border: none;
		background: none;
		cursor: pointer;
	}

	.result.active {
		background: color-mix(in srgb, var(--textColor, white) 8%, transparent);
	}

	.result > i {
		opacity: 0.6;
	}

	.empty {
		padding: 0.6em;
		opacity: 0.6;
	}
</style>
