<script>
	import {createEventDispatcher, onMount, tick} from 'svelte';
	import {IMAGE_PATTERN} from '../../utils/markdown';
	import {errorText, useNotify} from '../../utils/notify';
	import {MAX_COMMENT_IMAGES, PRESET_LIMITS} from '../../utils/reesabers';
	import {IMAGE_TYPES, isImageFile} from '../../utils/reesaber-inspect';
	import {openLightbox} from '../../utils/lightbox';
	import EmotePicker from './EmotePicker.svelte';
	import TextAssist from './TextAssist.svelte';

	export let value = '';
	export let placeholder = 'Add a comment';
	export let submitLabel = 'Comment';
	export let cancellable = false;
	export let autofocus = false;
	export let uploadImage = null;

	const MAX_LENGTH = 4000;
	const dispatch = createEventDispatcher();
	const notify = useNotify();

	let textarea;
	let busy = false;
	let uploading = 0;
	let dragging = false;

	$: images = [...value.matchAll(IMAGE_PATTERN)].map(match => ({markdown: match[0], link: match[2], index: match.index}));
	$: canAttach = !!uploadImage && images.length + uploading < MAX_COMMENT_IMAGES;

	onMount(() => autofocus && textarea?.focus());

	$: value, tick().then(resize);

	function resize() {
		if (!textarea) return;
		textarea.style.height = 'auto';
		textarea.style.height = `${Math.min(textarea.scrollHeight, 400)}px`;
	}

	async function submit() {
		const text = value.trim();
		if (!text || busy || uploading) return;
		busy = true;
		await new Promise(resolve => dispatch('submit', {value: text, done: resolve}));
		busy = false;
	}

	async function upload(files) {
		const pictures = [...files].filter(isImageFile);
		if (!pictures.length) return;
		const room = MAX_COMMENT_IMAGES - images.length - uploading;
		if (pictures.length > room) notify(`Up to ${MAX_COMMENT_IMAGES} pictures per comment`);

		await Promise.all(
			pictures.slice(0, Math.max(room, 0)).map(async file => {
				if (file.size > PRESET_LIMITS.imageSize) {
					notify(`${file.name}: pictures should be under ${PRESET_LIMITS.imageSize / 1024 / 1024} MB`);
					return;
				}
				uploading++;
				try {
					const media = await uploadImage(file);
					value = `${value.trimEnd()}${value.trim() ? '\n' : ''}![](${media.link})`;
				} catch (e) {
					notify(errorText(e, 'Failed to upload the picture'));
				} finally {
					uploading--;
				}
			})
		);
	}

	function removeImage(image) {
		const before = value.slice(0, image.index);
		const after = value.slice(image.index + image.markdown.length);
		value = before.endsWith('\n') && (!after || after.startsWith('\n')) ? before.slice(0, -1) + after : before + after;
	}

	function onFileInput(e) {
		upload(e.target.files);
		e.target.value = '';
	}

	function onPaste(e) {
		if (!uploadImage || !e.clipboardData?.files?.length) return;
		e.preventDefault();
		upload(e.clipboardData.files);
	}

	const hasFiles = e => !!uploadImage && [...(e.dataTransfer?.types ?? [])].includes('Files');

	function onDragOver(e) {
		if (!hasFiles(e)) return;
		e.preventDefault();
		dragging = true;
	}

	function onDrop(e) {
		dragging = false;
		if (!hasFiles(e)) return;
		e.preventDefault();
		upload(e.dataTransfer.files);
	}

	function onKeydown(e) {
		if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
		if (e.key === 'Escape' && cancellable) dispatch('cancel');
	}
</script>

<div
	class="composer"
	class:dragging
	on:dragover={onDragOver}
	on:dragleave={e => !e.currentTarget.contains(e.relatedTarget) && (dragging = false)}
	on:drop={onDrop}>
	<TextAssist {textarea}>
		<textarea
			bind:this={textarea}
			bind:value
			{placeholder}
			maxlength={MAX_LENGTH}
			rows="2"
			disabled={busy}
			on:keydown={onKeydown}
			on:paste={onPaste}></textarea>
	</TextAssist>

	{#if images.length || uploading}
		<div class="composer-images">
			{#each images as image, index}
				<div class="composer-image">
					<button
						type="button"
						class="composer-image-zoom"
						title="Click to enlarge"
						aria-label="Enlarge"
						on:click={() =>
							openLightbox(
								images.map(i => ({src: i.link})),
								index
							)}>
						<img src={image.link} alt="" loading="lazy" />
					</button>
					<button
						type="button"
						class="composer-image-remove"
						title="Remove the picture"
						aria-label="Remove the picture"
						on:click={() => removeImage(image)}><i class="fas fa-xmark"></i></button>
				</div>
			{/each}
			{#each Array(uploading) as _}
				<div class="composer-image uploading"><i class="fas fa-spinner fa-spin"></i></div>
			{/each}
		</div>
	{/if}

	<div class="composer-footer">
		<div class="composer-tools">
			<EmotePicker {textarea} disabled={busy} />
			{#if uploadImage}
				<label
					class="composer-tool"
					class:disabled={busy || !canAttach}
					title={canAttach ? 'Add pictures or GIFs (or paste them)' : `Up to ${MAX_COMMENT_IMAGES} pictures`}>
					<i class="far fa-image"></i>
					<input type="file" accept={IMAGE_TYPES.join(',')} multiple disabled={busy || !canAttach} on:change={onFileInput} />
				</label>
			{/if}
			<small class="composer-hint">**bold**, *italic*, ||spoiler||, @mention, :emote: · Ctrl+Enter to send</small>
		</div>
		<div class="composer-buttons">
			{#if cancellable}
				<button class="composer-button" disabled={busy} on:click={() => dispatch('cancel')}>Cancel</button>
			{/if}
			<button class="composer-button primary" disabled={busy || uploading > 0 || !value.trim()} on:click={submit}>
				{busy ? 'Sending...' : uploading ? 'Uploading...' : submitLabel}
			</button>
		</div>
	</div>
</div>

<style>
	.composer {
		display: flex;
		flex-direction: column;
		gap: 0.35em;
		border-radius: 8px;
	}

	.composer.dragging {
		outline: 2px dashed var(--beatleader-primary);
		outline-offset: 3px;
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

	.composer-tools {
		display: flex;
		align-items: center;
		gap: 0.15em;
		min-width: 0;
	}

	.composer-tool {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2em;
		height: 2em;
		border-radius: 6px;
		opacity: 0.65;
		cursor: pointer;
	}

	.composer-tool:hover:not(.disabled) {
		opacity: 1;
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
	}

	.composer-tool.disabled {
		opacity: 0.3;
		cursor: default;
	}

	.composer-tool input {
		display: none;
	}

	.composer-hint {
		margin-left: 0.35em;
		opacity: 0.5;
	}

	.composer-images {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4em;
	}

	.composer-image {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 4.5em;
		height: 4.5em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
		overflow: hidden;
	}

	.composer-image-zoom {
		width: 100%;
		height: 100%;
		padding: 0;
		border: none;
		background: none;
		cursor: zoom-in;
	}

	.composer-image img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.composer-image.uploading {
		opacity: 0.7;
	}

	.composer-image-remove {
		position: absolute;
		top: 0.2em;
		right: 0.2em;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 1.5em;
		height: 1.5em;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: rgb(0 0 0 / 70%);
		color: #fff;
		font-size: 0.8em;
		cursor: pointer;
	}

	.composer-image-remove:hover {
		background: #c0392b;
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
