<script>
	import {createEventDispatcher, onMount} from 'svelte';

	export let value = '';
	export let placeholder = 'Add a comment';
	export let submitLabel = 'Comment';
	export let cancellable = false;
	export let autofocus = false;

	const MAX_LENGTH = 4000;
	const dispatch = createEventDispatcher();

	let textarea;
	let busy = false;

	onMount(() => autofocus && textarea?.focus());

	$: value, resize();

	function resize() {
		if (!textarea) return;
		textarea.style.height = 'auto';
		textarea.style.height = `${Math.min(textarea.scrollHeight, 400)}px`;
	}

	async function submit() {
		const text = value.trim();
		if (!text || busy) return;
		busy = true;
		await new Promise(resolve => dispatch('submit', {value: text, done: resolve}));
		busy = false;
	}

	function onKeydown(e) {
		if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
		if (e.key === 'Escape' && cancellable) dispatch('cancel');
	}
</script>

<div class="composer">
	<textarea bind:this={textarea} bind:value {placeholder} maxlength={MAX_LENGTH} rows="2" disabled={busy} on:keydown={onKeydown}
	></textarea>
	<div class="composer-footer">
		<small class="composer-hint">**bold**, *italic*, `code`, ||spoiler||, links · Ctrl+Enter to send</small>
		<div class="composer-buttons">
			{#if cancellable}
				<button class="composer-button" disabled={busy} on:click={() => dispatch('cancel')}>Cancel</button>
			{/if}
			<button class="composer-button primary" disabled={busy || !value.trim()} on:click={submit}>
				{busy ? 'Sending...' : submitLabel}
			</button>
		</div>
	</div>
</div>

<style>
	.composer {
		display: flex;
		flex-direction: column;
		gap: 0.35em;
	}

	textarea {
		width: 100%;
		min-height: 3.2em;
		padding: 0.5em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
		color: inherit;
		font: inherit;
		resize: vertical;
	}

	textarea:focus {
		outline: none;
		border-color: var(--beatleader-primary);
	}

	.composer-footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.4em;
	}

	.composer-hint {
		opacity: 0.5;
	}

	.composer-buttons {
		display: flex;
		gap: 0.35em;
		margin-left: auto;
	}

	.composer-button {
		padding: 0.35em 0.9em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 999px;
		background: none;
		color: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.composer-button.primary {
		border-color: transparent;
		background: var(--beatleader-primary);
		color: #fff;
	}

	.composer-button:disabled {
		opacity: 0.5;
		cursor: default;
	}
</style>
