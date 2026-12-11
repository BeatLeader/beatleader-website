<script>
	import {renderMarkdown} from '../../utils/markdown';

	export let text = '';
</script>

<div class="markdown">{@html renderMarkdown(text)}</div>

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
</style>
