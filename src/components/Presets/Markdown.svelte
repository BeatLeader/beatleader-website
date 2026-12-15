<script>
	import {links} from 'svelte-routing';
	import {renderMarkdown, mentionIds} from '../../utils/markdown';
	import {customEmotesByName, mentionedPlayers, resolveMentions} from '../../utils/reesabers';
	import {openLightbox} from '../../utils/lightbox';

	export let text = '';

	$: ids = mentionIds(text);
	$: resolveMentions(ids);
	$: players = ids.length ? $mentionedPlayers : null;
	$: html = renderMarkdown(text, {emotes: $customEmotesByName, players});

	function onClick(e) {
		const picture = e.target.closest?.('a.md-image-link');
		if (!picture || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		const pictures = picture.closest('.md-spoiler')
			? [picture]
			: [...e.currentTarget.querySelectorAll('a.md-image-link')].filter(link => !link.closest('.md-spoiler'));
		openLightbox(
			pictures.map(link => ({src: link.getAttribute('href'), alt: link.querySelector('img')?.alt})),
			pictures.indexOf(picture)
		);
	}
</script>

<div class="markdown" use:links on:click={onClick}>{@html html}</div>

<style>
	.markdown {
		overflow-wrap: anywhere;
		line-height: 1.45;
	}

	.markdown :global(p) {
		margin: 0 0 0.6em;
	}

	.markdown :global(p:last-child) {
		margin-bottom: 0;
	}

	.markdown :global(h3),
	.markdown :global(h4),
	.markdown :global(h5) {
		margin: 0.6em 0 0.3em;
		font-weight: 700;
		text-transform: none;
	}

	.markdown :global(h3) {
		font-size: 1.3em;
	}

	.markdown :global(h4) {
		font-size: 1.15em;
	}

	.markdown :global(h5) {
		font-size: 1em;
	}

	.markdown :global(ul),
	.markdown :global(ol) {
		margin: 0 0 0.6em 1.4em;
	}

	.markdown :global(ul) {
		list-style: disc;
	}

	.markdown :global(ol) {
		list-style: decimal;
	}

	.markdown :global(blockquote) {
		margin: 0 0 0.3em;
		padding-left: 0.7em;
		border-left: 3px solid color-mix(in srgb, var(--textColor, white) 25%, transparent);
		opacity: 0.85;
	}

	.markdown :global(code) {
		padding: 0.1em 0.3em;
		border-radius: 4px;
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
		font-size: 0.9em;
	}

	.markdown :global(pre) {
		margin: 0 0 0.6em;
		padding: 0.6em;
		border-radius: 6px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
		overflow-x: auto;
	}

	.markdown :global(pre code) {
		padding: 0;
		background: none;
	}

	.markdown :global(.md-emote) {
		display: inline-block;
		width: auto;
		height: 1.375em;
		max-width: 3em;
		margin: 0 0.05em;
		vertical-align: -0.3em;
		object-fit: contain;
	}

	.markdown :global(.md-emote.jumbo) {
		height: 3em;
		max-width: 6em;
		margin: 0.1em 0.05em;
	}

	.markdown :global(.md-mention) {
		padding: 0 0.2em;
		border-radius: 4px;
		background: color-mix(in srgb, var(--beatleader-primary) 22%, transparent);
		color: color-mix(in srgb, var(--beatleader-primary) 45%, var(--textColor, white));
		font-weight: 600;
		white-space: nowrap;
	}

	.markdown :global(a.md-mention:hover) {
		background: color-mix(in srgb, var(--beatleader-primary) 40%, transparent);
		text-decoration: none;
	}

	.markdown :global(.md-mention.unknown),
	.markdown :global(.md-mention.loading) {
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
		color: inherit;
		font-weight: 500;
		opacity: 0.7;
	}

	.markdown :global(.md-image-link) {
		display: inline-block;
		max-width: min(100%, 26em);
		margin: 0.25em 0.3em 0.25em 0;
		vertical-align: top;
		line-height: 0;
		cursor: zoom-in;
	}

	.markdown :global(.md-image) {
		max-width: 100%;
		max-height: 20em;
		border-radius: 6px;
		object-fit: contain;
		background: rgb(0 0 0 / calc(25% * var(--presets-shade, 1)));
	}

	.markdown :global(.md-spoiler) {
		border-radius: 4px;
		background: color-mix(in srgb, var(--textColor, white) 20%, transparent);
		color: transparent;
		cursor: pointer;
	}

	.markdown :global(.md-spoiler:hover),
	.markdown :global(.md-spoiler:focus) {
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
		color: inherit;
	}

	.markdown :global(.md-spoiler:not(:hover):not(:focus) .md-emote) {
		opacity: 0;
	}

	.markdown :global(.md-spoiler:has(.md-image)) {
		display: inline-flex;
		flex-direction: column;
		align-items: flex-start;
		max-width: 100%;
		padding: 0.25em;
		border-radius: 8px;
		vertical-align: top;
	}

	.markdown :global(.md-spoiler .md-image-link) {
		overflow: hidden;
		border-radius: 6px;
	}

	.markdown :global(.md-spoiler .md-image) {
		max-width: min(26em, calc(100vw - 5em));
	}

	.markdown :global(.md-spoiler:not(:hover):not(:focus) .md-image-link) {
		pointer-events: none;
	}

	.markdown :global(.md-spoiler:not(:hover):not(:focus) .md-image) {
		filter: blur(18px) brightness(0.7);
	}
</style>
