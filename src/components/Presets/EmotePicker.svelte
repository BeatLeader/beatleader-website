<script>
	import {tick} from 'svelte';
	import {clickOutside} from '../../svelte-utils/actions/click-outside';
	import {insertText} from '../../utils/markdown';
	import {customEmotes, filterEmotes} from '../../utils/reesabers';

	export let textarea = null;
	export let disabled = false;
	export let align = 'left';

	let open = false;
	let query = '';
	let search;
	let caret = null;

	$: shown = filterEmotes($customEmotes, query);
	$: hovered = shown[0] ?? null;

	async function toggle() {
		if (open) {
			open = false;
			return;
		}
		caret = textarea ? [textarea.selectionStart, textarea.selectionEnd] : null;
		open = true;
		query = '';
		await tick();
		search?.focus();
	}

	function pick(emote, keepOpen = false) {
		if (!textarea) return;
		const [start, end] = caret ?? [textarea.value.length, textarea.value.length];
		const before = textarea.value.slice(0, start);
		const text = `${before && !/\s$/.test(before) ? ' ' : ''}:${emote.name}: `;
		insertText(textarea, text, start, end);
		caret = [start + text.length, start + text.length];
		if (!keepOpen) open = false;
	}

	function onSearchKeydown(e) {
		if (e.key === 'Enter' && shown[0]) {
			e.preventDefault();
			pick(shown[0], e.shiftKey);
		} else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			open = false;
			textarea?.focus();
		}
	}
</script>

{#if $customEmotes.length}
	<div class="emote-picker" use:clickOutside={{callback: open ? () => (open = false) : null}}>
		<button
			type="button"
			class="picker-button"
			class:open
			title="Emotes"
			aria-label="Emotes"
			aria-expanded={open}
			{disabled}
			on:click={toggle}><i class="far fa-face-smile"></i></button>

		{#if open}
			<div class="picker-panel" class:right={align === 'right'} role="dialog" aria-label="Emotes">
				<input
					bind:this={search}
					bind:value={query}
					class="picker-search"
					type="text"
					placeholder="Find an emote"
					aria-label="Find an emote"
					on:keydown={onSearchKeydown} />
				<div class="picker-grid">
					{#each shown as emote (emote.id)}
						<button
							type="button"
							class="picker-emote"
							title=":{emote.name}:"
							on:mouseenter={() => (hovered = emote)}
							on:focus={() => (hovered = emote)}
							on:click={e => pick(emote, e.shiftKey)}>
							<img src={emote.link} alt=":{emote.name}:" loading="lazy" draggable="false" />
						</button>
					{:else}
						<div class="picker-empty">No emotes match</div>
					{/each}
				</div>
				<div class="picker-footer">
					{#if hovered}
						<img src={hovered.link} alt="" />
						<span>:{hovered.name}:</span>
					{/if}
					<small>Shift+click to pick several</small>
				</div>
			</div>
		{/if}
	</div>
{/if}

<style>
	.emote-picker {
		position: relative;
		display: inline-flex;
	}

	.picker-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2em;
		height: 2em;
		padding: 0;
		border: none;
		border-radius: 6px;
		background: none;
		color: inherit;
		font-size: 1em;
		opacity: 0.65;
		cursor: pointer;
	}

	.picker-button:hover:not(:disabled),
	.picker-button.open {
		opacity: 1;
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
	}

	.picker-button:disabled {
		opacity: 0.3;
		cursor: default;
	}

	.picker-panel {
		position: absolute;
		top: calc(100% + 0.3em);
		left: 0;
		z-index: 30;
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		width: min(20em, calc(100vw - 2em));
		padding: 0.5em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 10px;
		background: var(--presets-popup, rgb(26 26 26));
		box-shadow: 0 8px 24px rgb(0 0 0 / 50%);
		color: var(--textColor, white);
	}

	.picker-panel.right {
		left: auto;
		right: 0;
	}

	.picker-search {
		width: 100%;
		padding: 0.35em 0.6em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 6px;
		background: rgb(0 0 0 / 35%);
		color: inherit;
		font: inherit;
	}

	.picker-search:focus {
		outline: none;
		border-color: var(--beatleader-primary);
	}

	.picker-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(2.4em, 1fr));
		max-height: 14em;
		overflow-y: auto;
		gap: 0.15em;
	}

	.picker-emote {
		display: flex;
		align-items: center;
		justify-content: center;
		aspect-ratio: 1;
		padding: 0.25em;
		border: none;
		border-radius: 6px;
		background: none;
		cursor: pointer;
	}

	.picker-emote:hover,
	.picker-emote:focus-visible {
		background: color-mix(in srgb, var(--textColor, white) 12%, transparent);
	}

	.picker-emote img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.picker-empty {
		grid-column: 1 / -1;
		padding: 0.5em;
		opacity: 0.6;
	}

	.picker-footer {
		display: flex;
		align-items: center;
		gap: 0.4em;
		min-height: 1.6em;
		font-size: 0.9em;
	}

	.picker-footer img {
		width: 1.5em;
		height: 1.5em;
		object-fit: contain;
	}

	.picker-footer span {
		min-width: 0;
		overflow: hidden;
		font-weight: 600;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.picker-footer small {
		margin-left: auto;
		white-space: nowrap;
		opacity: 0.5;
	}
</style>
