<script>
	import {debounce} from '../../utils/debounce';
	import {EMOTE_NAME, insertText} from '../../utils/markdown';
	import {customEmotes, filterEmotes, rememberMentionedPlayer, searchPlayers} from '../../utils/reesabers';

	export let textarea = null;

	const SHOWN = 6;
	const MENTION_TOKEN = /(?:^|[\s(>"'])@([^\s@<>][^\n@<>]{0,31})?$/;
	const EMOTE_TOKEN = new RegExp(`(?:^|[^0-9:]):(${EMOTE_NAME})$`);

	let wrapper;
	let token = null;
	let dismissed = null;
	let players = [];
	let active = 0;
	let loading = false;
	let requestId = 0;

	$: mention = token?.kind === 'mention';
	$: results = !token ? [] : mention ? players : filterEmotes($customEmotes, token.query, SHOWN + 2);
	$: open = !!token && (mention || results.length > 0);
	$: if (active >= results.length) active = 0;

	function findToken() {
		if (!textarea || textarea.selectionStart !== textarea.selectionEnd) return null;
		const caret = textarea.selectionStart;
		const before = textarea.value.slice(Math.max(0, caret - 40), caret);

		const mentionMatch = before.match(MENTION_TOKEN);
		if (mentionMatch) {
			const query = mentionMatch[1] ?? '';
			return {kind: 'mention', query, start: caret - query.length - 1, end: caret};
		}
		const emote = before.match(EMOTE_TOKEN);
		if (emote && !/https?:\/\/\S*$/.test(before)) {
			return {kind: 'emote', query: emote[1], start: caret - emote[1].length - 1, end: caret};
		}
		return null;
	}

	function update() {
		let next = findToken();
		if (next && next.kind === dismissed?.kind && next.start === dismissed.start) next = null;
		else dismissed = null;
		if (next?.kind !== token?.kind || next?.query !== token?.query) {
			active = 0;
			if (next?.kind === 'mention') search(next.query);
		}
		token = next;
	}

	function close() {
		token = null;
		players = [];
		requestId++;
		loading = false;
	}

	function dismiss() {
		dismissed = token;
		close();
	}

	const searchLater = debounce(async (query, id) => {
		let found = [];
		try {
			found = await searchPlayers(query, SHOWN);
		} catch {}
		if (id !== requestId) return;
		players = found;
		loading = false;
		if (!found.length && /\s/.test(query)) dismiss();
	}, 200);

	function search(query) {
		const id = ++requestId;
		players = [];
		loading = query.trim().length >= 2;
		if (loading) searchLater(query.trim(), id);
	}

	function pick(item) {
		if (!token || !item) return;
		const {start, end} = token;
		close();
		if (mention) {
			rememberMentionedPlayer({id: item.id, name: item.name, avatar: item.avatar, country: item.country});
			insertText(textarea, `<@${item.id}> `, start, end);
		} else {
			insertText(textarea, `:${item.name}: `, start, end);
		}
	}

	function onKeydown(e) {
		if (!open) return;
		if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && results.length) {
			active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
		} else if ((e.key === 'Enter' || e.key === 'Tab') && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && results[active]) {
			pick(results[active]);
		} else if (e.key === 'Escape') {
			dismiss();
		} else {
			return;
		}
		e.preventDefault();
		e.stopPropagation();
	}

	function onKeyup(e) {
		if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) update();
	}

	function onFocusOut(e) {
		if (!wrapper.contains(e.relatedTarget)) close();
	}
</script>

<div
	class="text-assist"
	bind:this={wrapper}
	on:keydown|capture={onKeydown}
	on:input={update}
	on:click={update}
	on:keyup={onKeyup}
	on:focusout={onFocusOut}>
	<slot />

	{#if open}
		<div class="assist-menu" role="listbox" aria-label={mention ? 'Players' : 'Emotes'}>
			<div class="assist-title">
				{#if mention}Mention a player{:else}Emotes matching <strong>:{token.query}</strong>{/if}
			</div>
			{#each results as item, index (item.id)}
				<button
					type="button"
					class="assist-item"
					class:active={index === active}
					role="option"
					aria-selected={index === active}
					tabindex="-1"
					on:mouseenter={() => (active = index)}
					on:mousedown|preventDefault={() => pick(item)}>
					<img class="assist-image" class:avatar={mention} src={mention ? item.avatar : item.link} alt="" loading="lazy" />
					<span class="assist-name">{mention ? item.name : `:${item.name}:`}</span>
				</button>
			{:else}
				<div class="assist-empty">
					{loading ? 'Searching...' : token.query.trim().length < 2 ? 'Type a player name' : 'No players found'}
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.text-assist {
		position: relative;
		display: flex;
		flex-direction: column;
	}

	.assist-menu {
		position: absolute;
		top: calc(100% + 0.25em);
		left: 0;
		z-index: 30;
		display: flex;
		flex-direction: column;
		width: min(100%, 22em);
		max-height: 18em;
		padding: 0.3em;
		overflow-y: auto;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: var(--presets-popup, rgb(26 26 26));
		box-shadow: 0 6px 20px rgb(0 0 0 / 45%);
		color: var(--textColor, white);
	}

	.assist-title {
		padding: 0.2em 0.45em 0.35em;
		font-size: 0.75em;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		opacity: 0.55;
	}

	.assist-title strong {
		text-transform: none;
	}

	.assist-item {
		display: flex;
		align-items: center;
		gap: 0.55em;
		padding: 0.3em 0.45em;
		border: none;
		border-radius: 6px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.assist-item.active {
		background: color-mix(in srgb, var(--beatleader-primary) 35%, transparent);
	}

	.assist-image {
		flex: none;
		width: 1.6em;
		height: 1.6em;
		object-fit: contain;
	}

	.assist-image.avatar {
		border-radius: 50%;
		object-fit: cover;
	}

	.assist-name {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.assist-empty {
		padding: 0.3em 0.45em 0.4em;
		opacity: 0.6;
	}
</style>
