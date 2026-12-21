<script>
	import {createEventDispatcher} from 'svelte';
	import {debounce} from '../../utils/debounce';
	import Spinner from '../Common/Spinner.svelte';

	const dispatch = createEventDispatcher();

	// async text => items with an id; the slot renders one
	export let search;
	export let text = '';
	export let placeholder = '';
	export let label = '';
	export let noResults = 'Nothing found';
	export let id = 'search-picker';

	let results = [];
	let open = false;
	let loading = false;
	let failed = false;
	let active = -1;
	let requestId = 0;

	const searchLater = debounce(run, 250);

	async function run(term) {
		const current = ++requestId;
		if (term.length < 2) {
			results = [];
			loading = false;
			return;
		}

		let found = [];
		let error = false;
		try {
			found = await search(term);
		} catch (e) {
			error = true;
		}
		if (current !== requestId) return;
		results = found;
		failed = error;
		active = results.length ? 0 : -1;
		loading = false;
	}

	function onInput() {
		open = true;
		loading = text.trim().length >= 2;
		// Whatever is still loading or shown was for the previous text
		requestId++;
		results = [];
		searchLater(text.trim());
	}

	function pick(item) {
		requestId++;
		text = '';
		results = [];
		open = false;
		dispatch('pick', item);
	}

	function onKeydown(e) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			if (!results.length) return;
			e.preventDefault();
			open = true;
			active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (open && results[active]) pick(results[active]);
		} else if (e.key === 'Escape') {
			open = false;
		}
	}
</script>

<div class="picker">
	<div class="search">
		<i class="fas fa-magnifying-glass"></i>
		<input
			type="text"
			bind:value={text}
			{placeholder}
			autocomplete="off"
			role="combobox"
			aria-label={label}
			aria-expanded={open && results.length > 0}
			aria-autocomplete="list"
			aria-controls={id}
			on:input={onInput}
			on:keydown={onKeydown}
			on:focus={() => (open = true)}
			on:blur={() => {
				open = false;
				dispatch('close');
			}} />
		{#if loading}<Spinner />{/if}
	</div>
	{#if open && text.trim().length >= 2 && !loading}
		<div class="results" {id} role="listbox">
			{#each results as item, index (item.id)}
				<button
					type="button"
					class="result"
					class:active={index === active}
					role="option"
					aria-selected={index === active}
					on:mouseenter={() => (active = index)}
					on:mousedown|preventDefault={() => pick(item)}>
					<slot {item} />
				</button>
			{:else}
				<div class="empty">{failed ? 'Search failed, try again' : noResults}</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		width: 100%;
	}

	.search {
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / 30%);
	}

	.search:focus-within {
		border-color: var(--beatleader-primary);
	}

	.search > i {
		opacity: 0.5;
	}

	input {
		flex: 1;
		min-width: 0;
		margin: 0;
		padding: 0.5em 0;
		border: none;
		outline: none;
		background: none;
		color: inherit;
		font: inherit;
	}

	input::placeholder {
		color: inherit;
		opacity: 0.4;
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
		background: rgb(26 26 26);
		box-shadow: 0 6px 20px rgb(0 0 0 / 50%);
	}

	.result {
		display: flex;
		align-items: center;
		gap: 0.6em;
		padding: 0.3em 0.4em;
		border: none;
		border-radius: 8px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.result.active {
		background: color-mix(in srgb, var(--textColor, white) 8%, transparent);
	}

	.empty {
		padding: 0.6em;
		opacity: 0.6;
	}
</style>
