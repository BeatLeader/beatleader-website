<script>
	import {presetViewerUrl, isVideoLink, PRESET_VISIBILITY} from '../../utils/reesabers';
	import {openLightbox} from '../../utils/lightbox';

	export let preset;

	const VIEWER = -1;

	let selected = 0;
	let viewerLoaded = false;
	let viewerFileId = preset.previewFileId ?? preset.files[0]?.id ?? null;
	let failed = new Set();

	$: items = galleryItems(preset);
	$: if (selected >= items.length) selected = items.length ? 0 : VIEWER;
	$: item = selected === VIEWER ? null : items[selected];
	$: posterImage = (preset.coverLink && !isVideoLink(preset.coverLink) ? preset.coverLink : null) ?? preset.previewStill ?? null;
	$: viewerFile = preset.files.find(f => f.id === viewerFileId);
	$: openToAll = preset.visibility === PRESET_VISIBILITY.public && preset.status === 0;
	$: viewerUrl = presetViewerUrl(preset.id, viewerFileId, openToAll ? null : (viewerFile?.link ?? null));

	const source = (item, failed) => (item.fallback && failed.has(item.link) ? item.fallback : item.link);
	const fail = link => (failed = new Set(failed).add(link));

	function magnify() {
		const pictures = items.filter(media => media.type !== 1);
		openLightbox(
			pictures.map(media => ({src: source(media, failed), alt: preset.name})),
			pictures.indexOf(item)
		);
	}

	function galleryItems(preset) {
		const items = [...(preset.media ?? [])];
		if (preset.previewLink) {
			const preview = {
				id: 'preview',
				type: 0,
				preview: true,
				link: preset.previewHd ?? preset.previewStill ?? preset.previewLink,
				fallback: preset.previewHd ? preset.previewStill : null,
				thumb: preset.previewStill ?? preset.previewLink,
			};
			items.splice(preset.coverLink && items.length ? 1 : 0, 0, preview);
		}
		if (preset.previewSwing) {
			items.push({
				id: 'swing',
				type: 0,
				swing: true,
				link: preset.previewSwing,
				thumb: preset.previewSwingPoster ?? preset.previewSwing,
			});
		}
		return items;
	}

	function thumbLabel(media, index) {
		if (media.preview) return 'Rendered preview';
		if (media.swing) return 'Saber swing';
		return `${media.type === 1 ? 'Video' : 'Image'} ${index + 1}`;
	}

	export function showViewer(fileId) {
		viewerFileId = fileId;
		selected = VIEWER;
		viewerLoaded = true;
	}
</script>

<div class="gallery">
	<div class="gallery-main">
		{#if item}
			{#key item.id}
				{#if item.type === 1}
					<!-- svelte-ignore a11y_media_has_caption -->
					<video src={item.link} controls playsinline preload="metadata"></video>
				{:else}
					<img
						class="zoomable"
						src={source(item, failed)}
						alt={preset.name}
						title="Click to enlarge"
						on:click={magnify}
						on:error={() => item.fallback && fail(item.link)} />
				{/if}
			{/key}
		{:else if viewerLoaded}
			<iframe src={viewerUrl} title="3D preview of {preset.name}" allow="fullscreen" allowfullscreen></iframe>
		{:else}
			<div class="viewer-poster" style:background-image={posterImage ? `url(${posterImage})` : null}>
				<button class="viewer-load" on:click={() => (viewerLoaded = true)}>
					<i class="fas fa-cube"></i>
					<span>Load 3D preview</span>
				</button>
				<small>Runs the ReeSabers editor in your browser (about 40 MB)</small>
			</div>
		{/if}
	</div>

	<div class="gallery-thumbs">
		<button
			class="gallery-thumb viewer-thumb"
			class:active={selected === VIEWER}
			title="3D preview"
			on:click={() => (selected = VIEWER)}>
			<i class="fas fa-cube"></i>
			<span>3D</span>
		</button>
		{#each items as media, index (media.id)}
			<button
				class="gallery-thumb"
				class:active={selected === index}
				aria-label={thumbLabel(media, index)}
				title={media.swing ? 'Saber swing' : null}
				on:click={() => (selected = index)}>
				{#if media.type === 1}
					<!-- svelte-ignore a11y_media_has_caption -->
					<video src={media.link} preload="metadata" muted></video>
					<i class="fas fa-play thumb-play"></i>
				{:else}
					<img src={media.thumb ?? media.link} alt="" loading="lazy" />
					{#if media.swing}<i class="fas fa-play thumb-play"></i>{/if}
				{/if}
			</button>
		{/each}
	</div>
	{#if selected === VIEWER && viewerLoaded && preset.files.length > 1}
		<small class="viewer-caption">Showing {viewerFile?.name}. Use the cube buttons next to the downloads to switch variants.</small>
	{/if}
</div>

<style>
	.gallery {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
	}

	.gallery-main {
		position: relative;
		aspect-ratio: 16 / 9;
		border-radius: 10px;
		overflow: hidden;
		background: #000;
	}

	.gallery-main img,
	.gallery-main video,
	.gallery-main iframe {
		width: 100%;
		height: 100%;
		object-fit: contain;
		border: none;
		display: block;
	}

	.gallery-main img.zoomable {
		cursor: zoom-in;
	}

	.viewer-poster {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.6em;
		background: linear-gradient(135deg, #ff1f6b33, #1f8bff33) center / cover no-repeat;
	}

	.viewer-poster::before {
		content: '';
		position: absolute;
		inset: 0;
		background: #000000a0;
		backdrop-filter: blur(6px);
	}

	.viewer-poster > * {
		position: relative;
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.viewer-load {
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.6em 1.2em;
		border: none;
		border-radius: 999px;
		background: var(--beatleader-primary);
		color: #fff;
		font-size: 1.1em;
		font-weight: 600;
		cursor: pointer;
	}

	.viewer-load:hover {
		filter: brightness(1.15);
	}

	.viewer-poster small {
		opacity: 0.75;
	}

	.gallery-thumbs {
		display: flex;
		gap: 0.4em;
		overflow-x: auto;
		padding-bottom: 0.2em;
	}

	.gallery-thumb {
		position: relative;
		flex: 0 0 auto;
		width: 6.4em;
		aspect-ratio: 16 / 9;
		padding: 0;
		border: 2px solid transparent;
		border-radius: 6px;
		overflow: hidden;
		background: #111;
		color: inherit;
		cursor: pointer;
		opacity: 0.7;
	}

	.gallery-thumb:hover,
	.gallery-thumb.active {
		opacity: 1;
	}

	.gallery-thumb.active {
		border-color: var(--beatleader-primary);
	}

	.gallery-thumb img,
	.gallery-thumb video {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.viewer-thumb {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.1em;
		background: linear-gradient(135deg, #ff1f6b55, #1f8bff55);
		font-weight: 700;
	}

	.thumb-play {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		text-shadow: 0 0 6px #000;
	}

	.viewer-caption {
		opacity: 0.7;
	}
</style>
