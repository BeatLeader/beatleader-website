<script>
	import {reeApi, isVideoLink, presetParts, flagsToList} from '../../utils/reesabers';
	import {debounce} from '../../utils/debounce';
	import Spinner from '../Common/Spinner.svelte';

	export let value = null;
	export let excludeId = null;

	const SHOWN = 8;

	let query = '';
	let results = [];
	let open = false;
	let loading = false;
	let active = -1;
	let requestId = 0;

	$: if (value && !value.owner) complete(value);

	const thumbnail = item => item.previewStill ?? (item.coverLink && !isVideoLink(item.coverLink) ? item.coverLink : null);
	const searchLater = debounce(search, 250);

	function idFrom(text) {
		const match = text.match(/reepreset\/(\d+)/) ?? text.match(/^#?(\d+)$/);
		return match ? parseInt(match[1], 10) : null;
	}

	async function search(text) {
		const id = ++requestId;
		const trimmed = text.trim();
		if (!trimmed) {
			results = [];
			loading = false;
			return;
		}

		loading = true;
		const presetId = idFrom(trimmed);
		const isLink = trimmed.includes('/');
		const [byId, byName] = await Promise.all([
			presetId ? reeApi('GET', `reepreset/${presetId}`).catch(() => null) : null,
			isLink ? null : reeApi('GET', `reepresets?search=${encodeURIComponent(trimmed)}&sort=top&count=${SHOWN + 1}`).catch(() => null),
		]);
		if (id !== requestId) return;

		const found = [...(byId?.status === 0 ? [byId] : []), ...(byName?.data ?? [])];
		results = found.filter((p, index) => p.id !== excludeId && found.findIndex(other => other.id === p.id) === index).slice(0, SHOWN);
		active = results.length ? 0 : -1;
		loading = false;
	}

	function onInput(e) {
		query = e.target.value;
		open = true;
		if (query.trim()) loading = true;
		searchLater(query);
	}

	function pick(item) {
		value = item;
		query = '';
		results = [];
		open = false;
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

	async function complete(current) {
		const full = await reeApi('GET', `reepreset/${current.id}`).catch(() => null);
		if (full && value?.id === current.id) value = full;
	}
</script>

{#if value}
	{@const image = thumbnail(value)}
	<div class="picked">
		<span class="thumb">
			{#if image}<img src={image} alt="" />{:else}<i class="fas fa-wand-magic-sparkles"></i>{/if}
		</span>
		<span class="info">
			<a class="name" href="/reepreset/{value.id}" target="_blank" rel="noopener" title="Open in a new tab">{value.name}</a>
			{#if value.owner}<span class="meta">by {value.owner.name}</span>{/if}
		</span>
		<button type="button" class="clear" title="Not a remix" aria-label="Clear the original preset" on:click={() => (value = null)}
			><i class="fas fa-xmark"></i></button>
	</div>
{:else}
	<div class="picker">
		<div class="search">
			<i class="fas fa-magnifying-glass"></i>
			<input
				type="text"
				value={query}
				placeholder="Search by name or author, or paste a link"
				role="combobox"
				aria-label="Original preset"
				aria-expanded={open && results.length > 0}
				aria-autocomplete="list"
				aria-controls="preset-picker-results"
				on:input={onInput}
				on:keydown={onKeydown}
				on:focus={() => (open = true)}
				on:blur={() => (open = false)} />
			{#if loading}<span class="loading"><Spinner /></span>{/if}
		</div>
		{#if open && query.trim()}
			<div class="results" id="preset-picker-results" role="listbox">
				{#each results as item, index (item.id)}
					{@const image = thumbnail(item)}
					<button
						type="button"
						class="result"
						class:active={index === active}
						role="option"
						aria-selected={index === active}
						on:mouseenter={() => (active = index)}
						on:mousedown|preventDefault={() => pick(item)}>
						<span class="thumb">
							{#if image}<img src={image} alt="" loading="lazy" />{:else}<i class="fas fa-wand-magic-sparkles"></i>{/if}
						</span>
						<span class="info">
							<span class="name">{item.name}</span>
							<span class="meta">
								{item.owner.name}
								<span class="parts">
									{#each flagsToList(item.parts, presetParts) as part}
										<i class={part.iconFa} title={part.label}></i>
									{/each}
								</span>
							</span>
						</span>
					</button>
				{:else}
					{#if !loading}<div class="empty">No presets found</div>{/if}
				{/each}
			</div>
		{/if}
	</div>
{/if}

<style>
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

	.result,
	.picked {
		display: flex;
		align-items: center;
		gap: 0.6em;
		padding: 0.3em;
		border-radius: 6px;
		color: inherit;
		font: inherit;
		text-align: left;
	}

	.result {
		border: none;
		background: none;
		cursor: pointer;
	}

	.result.active {
		background: color-mix(in srgb, var(--textColor, white) 8%, transparent);
	}

	.picked {
		padding: 0.35em 0.4em 0.35em 0.35em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
	}

	.thumb {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 4.8em;
		aspect-ratio: 16 / 9;
		border-radius: 5px;
		overflow: hidden;
		background: linear-gradient(135deg, #ff1f6b33, #1f8bff33);
		color: color-mix(in srgb, var(--textColor, white) 25%, transparent);
	}

	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.info {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		line-height: 1.3;
	}

	.name {
		overflow: hidden;
		font-weight: 600;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: inherit;
	}

	a.name:hover {
		text-decoration: underline;
	}

	.meta {
		display: flex;
		align-items: center;
		gap: 0.6em;
		overflow: hidden;
		font-size: 0.8em;
		color: color-mix(in srgb, var(--textColor, white) 64%, transparent);
		white-space: nowrap;
	}

	.parts {
		display: inline-flex;
		gap: 0.35em;
	}

	.empty {
		padding: 0.6em;
		opacity: 0.6;
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.clear {
		flex: none;
		padding: 0.2em 0.4em;
		border: none;
		border-radius: 4px;
		background: none;
		color: inherit;
		opacity: 0.6;
		cursor: pointer;
	}

	.clear:hover {
		opacity: 1;
		background: color-mix(in srgb, var(--textColor, white) 8%, transparent);
	}
</style>
