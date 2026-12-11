<script>
	import {errorText, useNotify} from '../../utils/notify';
	import {presetEmotes, loadPresetEmotes, reeApi} from '../../utils/reesabers';
	import EmoteIcon from './EmoteIcon.svelte';

	export let presetId;
	export let reactions = [];
	export let canReact = false;

	const notify = useNotify();

	let pending = false;
	let open = false;
	let bar;

	loadPresetEmotes();

	$: byId = new Map(reactions.map(r => [r.emote, r]));
	$: extraIndex = new Map($presetEmotes.filter(e => !byId.has(e.id)).map((e, index) => [e.id, index]));

	async function toggle(id) {
		if (!open) {
			open = true;
			return;
		}
		if (!canReact || pending) return;

		const current = byId.get(id);
		const bump = (delta, mine) => reactions.map(r => (r.emote === id ? {...r, count: r.count + delta, mine} : r));
		if (!current) reactions = [...reactions, {emote: id, count: 1, mine: true}];
		else if (!current.mine) reactions = bump(1, true);
		else reactions = current.count > 1 ? bump(-1, false) : reactions.filter(r => r.emote !== id);

		pending = true;
		try {
			reactions = await reeApi('POST', `reepreset/${presetId}/reaction?emote=${id}`);
		} catch (e) {
			notify(errorText(e, 'Failed to react'));
		} finally {
			pending = false;
		}
	}

	function onPointerEnter(e) {
		if (e.pointerType === 'mouse') open = true;
	}

	function onPointerLeave(e) {
		if (e.pointerType === 'mouse' && !bar.querySelector(':focus-visible')) open = false;
	}

	function onFocusOut(e) {
		if (!bar.contains(e.relatedTarget) && !bar.matches(':hover')) open = false;
	}

	function onWindowPointerDown(e) {
		if (open && !bar.contains(e.target)) open = false;
	}
</script>

<svelte:window on:pointerdown={onWindowPointerDown} />

<div
	class="emote-bar"
	class:open
	bind:this={bar}
	role="group"
	aria-label="Reactions"
	on:pointerenter={onPointerEnter}
	on:pointerleave={onPointerLeave}
	on:focusin={() => (open = true)}
	on:focusout={onFocusOut}>
	{#each $presetEmotes as emote (emote.id)}
		{@const reaction = byId.get(emote.id)}
		<button
			class="emote-button"
			class:mine={reaction?.mine}
			class:extra={!reaction}
			style="--extra-index: {extraIndex.get(emote.id) ?? 0}"
			tabindex={reaction || open ? 0 : -1}
			disabled={open && !canReact}
			title={canReact ? emote.name : `${emote.name} - log in to react`}
			on:click={() => toggle(emote.id)}>
			<EmoteIcon id={emote.id} size="1.5em" />
			{#if reaction}<span class="emote-count">{reaction.count}</span>{/if}
		</button>
	{/each}
	{#if !reactions.length}
		<button class="emote-button placeholder" tabindex={open ? -1 : 0} title="React" aria-label="React" on:click={() => (open = true)}>
			<i class="far fa-face-smile"></i>
			<i class="fas fa-plus placeholder-plus"></i>
		</button>
	{/if}
</div>

<style>
	.emote-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.emote-button {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		max-width: 6em;
		height: 2.1em;
		margin: 0 0.3em 0.3em 0;
		padding: 0 0.55em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 12%, transparent);
		border-radius: 999px;
		background: rgb(0 0 0 / calc(35% * var(--presets-shade, 1)));
		color: inherit;
		font-size: 0.95em;
		white-space: nowrap;
		overflow: hidden;
		cursor: pointer;
		transition:
			max-width 0.25s ease,
			padding 0.25s ease,
			margin 0.25s ease,
			border-width 0.25s ease,
			opacity 0.2s ease,
			background 0.15s,
			transform 0.1s;
	}

	.emote-button:not(:disabled):hover {
		background: color-mix(in srgb, var(--textColor, white) 14%, transparent);
	}

	.emote-button:not(:disabled):active {
		transform: scale(0.94);
	}

	.emote-button:disabled {
		cursor: default;
	}

	.emote-button.mine {
		border-color: var(--beatleader-primary);
		background: color-mix(in srgb, var(--beatleader-primary) 28%, transparent);
	}

	.emote-button.extra,
	.emote-bar.open .emote-button.placeholder {
		max-width: 0;
		margin-right: 0;
		padding: 0;
		border-width: 0;
		opacity: 0;
		pointer-events: none;
	}

	.emote-bar.open .emote-button.extra {
		max-width: 6em;
		margin-right: 0.3em;
		padding: 0 0.55em;
		border-width: 1px;
		opacity: 0.55;
		pointer-events: auto;
		transition-delay: calc(var(--extra-index) * 18ms);
	}

	.emote-bar.open .emote-button.extra:not(:disabled):hover,
	.emote-bar.open .emote-button.extra:focus-visible {
		opacity: 1;
	}

	.emote-button.placeholder {
		gap: 0.15em;
		color: color-mix(in srgb, var(--textColor, white) 55%, transparent);
	}

	.placeholder-plus {
		font-size: 0.6em;
	}

	.emote-count {
		font-weight: 600;
		min-width: 0.8em;
	}
</style>
