<script>
	import {tick} from 'svelte';
	import {fade} from 'svelte/transition';

	export let store;

	const SWIPE_DISTANCE = 50;

	let stage;
	let img;
	let zoomed = false;
	let zoomWidth = 0;
	let loaded = false;
	let failed = false;
	let drag = null;
	let dragged = false;
	let touch = null;

	$: images = $store?.images ?? [];
	$: index = $store?.index ?? 0;
	$: image = images[index] ?? null;
	$: image, reset();
	$: document.documentElement.classList.toggle('lightbox-open', !!image);

	function reset() {
		zoomed = false;
		loaded = false;
		failed = false;
	}

	const close = () => store.set(null);

	function go(step) {
		if (images.length < 2) return;
		store.update(s => s && {...s, index: (s.index + step + s.images.length) % s.images.length});
	}

	function onKeydown(e) {
		if (!image) return;
		if (e.key === 'Escape') close();
		else if (e.key === 'ArrowLeft') go(-1);
		else if (e.key === 'ArrowRight') go(1);
		else return;
		e.preventDefault();
		e.stopPropagation();
	}

	async function toggleZoom(e) {
		if (zoomed) {
			zoomed = false;
			return;
		}
		const rect = img.getBoundingClientRect();
		if (!rect.width || !rect.height) return;
		const x = (e.clientX - rect.left) / rect.width;
		const y = (e.clientY - rect.top) / rect.height;
		zoomWidth = Math.round(rect.width * Math.max(img.naturalWidth / rect.width, 2));
		zoomed = true;
		await tick();
		const box = stage.getBoundingClientRect();
		stage.scrollLeft = img.offsetLeft + x * img.offsetWidth - (e.clientX - box.left);
		stage.scrollTop = img.offsetTop + y * img.offsetHeight - (e.clientY - box.top);
	}

	function onImageClick(e) {
		if (dragged) return;
		toggleZoom(e);
	}

	function onPointerDown(e) {
		dragged = false;
		if (!zoomed || e.pointerType !== 'mouse' || e.button !== 0) return;
		e.preventDefault();
		img.setPointerCapture(e.pointerId);
		drag = {x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop, moved: false};
	}

	function onPointerMove(e) {
		if (!drag) return;
		const dx = e.clientX - drag.x;
		const dy = e.clientY - drag.y;
		if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
		stage.scrollLeft = drag.left - dx;
		stage.scrollTop = drag.top - dy;
	}

	function onPointerUp() {
		if (!drag) return;
		dragged = drag.moved;
		drag = null;
	}

	function onTouchStart(e) {
		touch = !zoomed && e.touches.length === 1 ? {x: e.touches[0].clientX, y: e.touches[0].clientY} : null;
	}

	function onTouchEnd(e) {
		if (!touch) return;
		const dx = e.changedTouches[0].clientX - touch.x;
		const dy = e.changedTouches[0].clientY - touch.y;
		touch = null;
		if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > 1.5 * Math.abs(dy)) go(dx < 0 ? 1 : -1);
	}
</script>

<svelte:window on:keydown|capture={onKeydown} />

{#if image}
	<div class="lightbox" role="dialog" aria-modal="true" aria-label="Picture viewer" transition:fade={{duration: 150}}>
		<div
			class="lightbox-stage"
			bind:this={stage}
			on:click={e => e.target === stage && close()}
			on:touchstart|passive={onTouchStart}
			on:touchend={onTouchEnd}>
			{#key image.src}
				<img
					bind:this={img}
					class:zoomed
					class:loaded
					src={image.src}
					alt={image.alt ?? ''}
					draggable="false"
					style:width={zoomed ? `${zoomWidth}px` : null}
					on:load={() => (loaded = true)}
					on:error={() => (failed = true)}
					on:click={onImageClick}
					on:pointerdown={onPointerDown}
					on:pointermove={onPointerMove}
					on:pointerup={onPointerUp} />
			{/key}
		</div>
		{#if failed}
			<span class="lightbox-message">Couldn't load this picture</span>
		{:else if !loaded}
			<i class="fas fa-spinner fa-spin lightbox-spinner"></i>
		{/if}

		{#if images.length > 1}
			<span class="lightbox-count">{index + 1} / {images.length}</span>
			<button class="lightbox-button lightbox-nav prev" title="Previous" aria-label="Previous picture" on:click={() => go(-1)}
				><i class="fas fa-chevron-left"></i></button>
			<button class="lightbox-button lightbox-nav next" title="Next" aria-label="Next picture" on:click={() => go(1)}
				><i class="fas fa-chevron-right"></i></button>
		{/if}
		<div class="lightbox-bar">
			<a
				class="lightbox-button"
				href={image.src}
				target="_blank"
				rel="noopener noreferrer"
				title="Open the original"
				aria-label="Open the original"><i class="fas fa-up-right-from-square"></i></a>
			<button class="lightbox-button" title="Close (Esc)" aria-label="Close" on:click={close}><i class="fas fa-xmark"></i></button>
		</div>
	</div>
{/if}

<style>
	:global(html.lightbox-open) {
		overflow: hidden;
	}

	.lightbox {
		position: fixed;
		inset: 0;
		z-index: 10000;
		background: rgb(0 0 0 / 88%);
		color: #fff;
	}

	.lightbox-stage {
		position: absolute;
		inset: 0;
		display: flex;
		box-sizing: border-box;
		padding: 3.4em 4.2em;
		overflow: auto;
		overscroll-behavior: contain;
	}

	.lightbox-stage img {
		flex-shrink: 0;
		margin: auto;
		max-width: 100%;
		max-height: 100%;
		border-radius: 4px;
		object-fit: contain;
		opacity: 0;
		transition: opacity 0.15s;
		cursor: zoom-in;
		user-select: none;
	}

	.lightbox-stage img.loaded {
		opacity: 1;
	}

	.lightbox-stage img.zoomed {
		max-width: none;
		max-height: none;
		height: auto;
		border-radius: 0;
		cursor: zoom-out;
	}

	.lightbox-spinner,
	.lightbox-message {
		position: absolute;
		top: 50%;
		left: 50%;
		opacity: 0.7;
		transform: translate(-50%, -50%);
		pointer-events: none;
	}

	.lightbox-spinner {
		font-size: 2em;
	}

	.lightbox-message {
		white-space: nowrap;
	}

	.lightbox-bar {
		position: absolute;
		top: 0.6em;
		right: 0.6em;
		display: flex;
		gap: 0.4em;
	}

	.lightbox-count {
		position: absolute;
		top: 1.1em;
		left: 1em;
		font-size: 0.95em;
		font-weight: 600;
		opacity: 0.8;
		pointer-events: none;
	}

	.lightbox-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.4em;
		height: 2.4em;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: rgb(255 255 255 / 12%);
		color: #fff;
		font-size: 1em;
		cursor: pointer;
	}

	.lightbox-button:hover {
		background: rgb(255 255 255 / 25%);
		color: #fff;
	}

	.lightbox-nav {
		position: absolute;
		top: 50%;
		width: 2.8em;
		height: 2.8em;
		transform: translateY(-50%);
	}

	.lightbox-nav.prev {
		left: 0.7em;
	}

	.lightbox-nav.next {
		right: 0.7em;
	}

	@media screen and (max-width: 767px) {
		.lightbox-stage {
			padding: 3.4em 0.4em;
		}

		.lightbox-nav {
			top: auto;
			bottom: 0.6em;
			transform: none;
		}
	}
</style>
