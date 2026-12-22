<script context="module">
	let releaseSwiped = null;
</script>

<script>
	import {onDestroy} from 'svelte';
	import {slide} from 'svelte/transition';
	import {cubicOut} from 'svelte/easing';
	import {
		presetParts,
		flagsToList,
		isVideoLink,
		partOfRootType,
		rootTypeNames,
		formatFileSize,
		presetDownloadUrl,
		presetAuthors,
		joinNames,
		PRESET_VISIBILITY,
	} from '../../utils/reesabers';
	import {loadGifFrames, frameDelayMs} from '../../utils/gif';
	import {presetGlow, SPREAD_LOCAL} from '../../utils/presetGlow';
	import {openPresetPage, prefetchPresetPage, morphTarget} from '../../utils/preset-morph';
	import EmoteIcon from './EmoteIcon.svelte';

	export let preset;

	const visibilityBadges = {
		[PRESET_VISIBILITY.private]: {title: 'Private: only you can open it', iconFa: 'fas fa-lock'},
		[PRESET_VISIBILITY.link]: {title: "Anyone with the link can open it, it's not listed", iconFa: 'fas fa-link'},
	};

	let open = false;
	let dropdownHeight = 0;
	let hoverTimeout;
	let video;
	let stillFailed = false;
	let stillGlow = null;
	let coverHeight = 0;

	let decoded = null;
	let decodedUrl = null;
	let decodeFailed = false;
	let loadProgress = 0;
	let canvas;
	let frame = 0;
	let mouseInside = false;
	let scrubbed = false;
	let anchorX = null;
	let anchorFrame = 0;
	let moved = false;
	let playTimer;
	let gifLoaded = false;
	let touchStart = null;
	let swiped = false;
	let swiping = false;
	let opening = false;

	$: badges = [
		...flagsToList(preset.parts, presetParts).map(part => ({title: part.label, iconFa: part.iconFa})),
		preset.hasVideo && {title: 'Has a video', iconFa: 'fas fa-play'},
		visibilityBadges[preset.visibility],
	].filter(Boolean);
	$: url = `/reepreset/${preset.id}`;
	$: morphing = $morphTarget === preset.id;
	$: authors = presetAuthors(preset);
	$: authorNames = joinNames(authors.map(author => author.name));
	$: coverImage = preset.coverLink && !isVideoLink(preset.coverLink) ? preset.coverLink : null;
	$: previewGif = preset.previewLink ?? null;
	$: previewStill = previewGif && !stillFailed ? preset.previewStill : null;
	$: previewStill, (stillGlow = null);
	$: glowImage = previewStill ? stillGlow : coverImage;
	$: active = (open || swiping) && !!previewGif;
	$: active ? loadFrames(previewGif) : resetPreview();
	$: if (canvas && decoded) canvas.getContext('2d').putImageData(decoded.frames[frame].image, 0, 0);
	$: if (frame !== 0) moved = true;
	$: playing = !!decoded && !mouseInside && !scrubbed;
	$: playing ? startPlaying() : stopPlaying();
	$: files = preset.files ?? [];
	$: seenState = preset.seenTimeset == null ? null : files.some(f => f.timeset > preset.seenTimeset) ? 'updated' : 'seen';
	$: upvotes = preset.upvotes ?? 0;
	$: downvotes = preset.downvotes ?? 0;
	$: topReaction = preset.reactions?.[0];
	$: raised = open || dropdownHeight > 0;
	$: if (video) open && !previewGif ? video.play().catch(() => {}) : video.pause();

	function setOpen(value, delay = 0) {
		clearTimeout(hoverTimeout);
		hoverTimeout = setTimeout(() => (open = value), delay);
	}

	function onFocusOut(e) {
		if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
	}

	function onPointerEnter(e) {
		if (e.pointerType !== 'touch') mouseInside = true;
	}

	function onPointerLeave(e) {
		if (e.pointerType !== 'touch') mouseInside = false;
	}

	function onStillLoad(e) {
		stillGlow = presetGlow(e.currentTarget, SPREAD_LOCAL) ?? previewStill;
	}

	async function loadFrames(url) {
		if (decodedUrl === url) return;
		decodedUrl = url;
		decoded = null;
		decodeFailed = false;
		loadProgress = 0;
		try {
			const result = await loadGifFrames(url, progress => decodedUrl === url && (loadProgress = progress));
			if (decodedUrl === url) decoded = result;
		} catch (e) {
			if (decodedUrl === url) decodeFailed = true;
		}
	}

	function resetPreview() {
		decodedUrl = null;
		decoded = null;
		frame = 0;
		moved = false;
		scrubbed = false;
		anchorX = null;
		gifLoaded = false;
	}

	function startPlaying() {
		stopPlaying();
		playTimer = setTimeout(() => {
			if (!decoded) return;
			frame = (frame + 1) % decoded.frames.length;
			startPlaying();
		}, frameDelayMs(decoded.frames[frame].delay));
	}

	function stopPlaying() {
		clearTimeout(playTimer);
	}

	function onCoverPointerDown(e) {
		if (e.pointerType !== 'touch' || !e.isPrimary) return;
		touchStart = {x: e.clientX, y: e.clientY};
		swiped = false;
	}

	function onCoverPointerMove(e) {
		if (e.pointerType === 'touch' && touchStart && !swiped) {
			const dx = Math.abs(e.clientX - touchStart.x);
			if (dx > 8 && dx > Math.abs(e.clientY - touchStart.y)) startSwiping();
		}
		scrub(e);
	}

	function onCoverPointerEnd() {
		touchStart = null;
		anchorX = null;
	}

	function startSwiping() {
		swiped = true;
		if (releaseSwiped !== stopSwiping) {
			releaseSwiped?.();
			releaseSwiped = stopSwiping;
		}
		swiping = true;
	}

	function stopSwiping() {
		swiping = false;
	}

	function onMainPointerDown(e) {
		if (e.pointerType !== 'touch' && e.button === 0) prefetchPresetPage(preset.id);
	}

	async function openPreset() {
		if (swiped) {
			swiped = false;
			return;
		}
		opening = true;
		await openPresetPage(preset.id, url);
		opening = false;
	}

	function scrub(e) {
		if (!decoded || !e.isPrimary || (e.pointerType === 'touch' && !swiped)) return;
		const rect = e.currentTarget.getBoundingClientRect();
		const x = (e.clientX - rect.left) / rect.width;
		if (anchorX === null) {
			anchorX = x;
			anchorFrame = frame;
		}
		scrubbed = true;
		const count = decoded.frames.length;
		frame = (((anchorFrame - Math.round((x - anchorX) * count)) % count) + count) % count;
	}

	onDestroy(() => {
		clearTimeout(hoverTimeout);
		stopPlaying();
		if (releaseSwiped === stopSwiping) releaseSwiped = null;
	});
</script>

<div
	class="preset-card"
	class:open
	class:raised
	class:seen={seenState === 'seen'}
	class:opening
	class:morphing
	style="--dropdown-height: {dropdownHeight}px"
	role="group"
	on:mouseenter={() => setOpen(true, 120)}
	on:mouseleave={() => setOpen(false)}
	on:pointerenter={onPointerEnter}
	on:pointerleave={onPointerLeave}
	on:focusin={() => setOpen(true)}
	on:focusout={onFocusOut}>
	<div class="card-surface">
		{#if glowImage || previewStill}
			<div class="cinematics-canvas" style:height="{coverHeight}px">
				<div class="cinematics-image" class:pending={!glowImage} style:background-image={glowImage ? `url(${glowImage})` : null}>
				</div>
			</div>
		{/if}
	</div>

	<a class="card-main" href={url} on:click|preventDefault={openPreset} on:pointerdown={onMainPointerDown}>
		<div
			class="preset-cover"
			class:scrubbable={!!previewGif}
			bind:clientHeight={coverHeight}
			on:pointerdown={onCoverPointerDown}
			on:pointermove={onCoverPointerMove}
			on:pointerup={onCoverPointerEnd}
			on:pointercancel={onCoverPointerEnd}
			on:pointerleave={onCoverPointerEnd}>
			{#if previewStill}
				<img
					src={previewStill}
					alt=""
					loading="lazy"
					crossorigin="anonymous"
					on:load={onStillLoad}
					on:error={() => (stillFailed = true)} />
			{:else if isVideoLink(preset.coverLink)}
				<!-- svelte-ignore a11y_media_has_caption -->
				<video bind:this={video} src="{preset.coverLink}#t=0.5" muted loop preload="metadata" playsinline></video>
			{:else if preset.coverLink}
				<img src={preset.coverLink} alt="" loading="lazy" />
			{:else}
				<div class="preset-cover-placeholder"><i class="fas fa-wand-magic-sparkles"></i></div>
			{/if}
			{#if decoded}
				<canvas
					class="preview-frames"
					class:held={!moved && !!previewStill}
					bind:this={canvas}
					width={decoded.width}
					height={decoded.height}></canvas>
			{:else if active && decodeFailed}
				<img class="preview-animation" class:loaded={gifLoaded} src={previewGif} alt="" on:load={() => (gifLoaded = true)} />
			{:else if active}
				<div class="preview-progress" style:transform="scaleX({loadProgress})"></div>
			{/if}
			<div class="preset-cover-badges">
				{#each badges as badge}
					<span class="preset-badge" title={badge.title}><i class={badge.iconFa}></i></span>
				{/each}
			</div>
			{#if seenState === 'updated'}
				<span class="preset-seen updated" title="New files since you last opened it"
					><i class="fas fa-arrows-rotate"></i>Updated</span>
			{:else if seenState === 'seen'}
				<span class="preset-seen" title="You've opened this preset"><i class="fas fa-eye"></i>Seen</span>
			{/if}
			{#if preset.status === 1}
				<span class="preset-removed">Removed</span>
			{/if}
		</div>

		<div class="preset-info">
			<span class="preset-name" title={preset.name}>{preset.name}</span>
			<span class="preset-author" title={authors.length > 1 ? `By ${authorNames}` : null}>
				{#each authors.slice(0, 3) as author, index (author.id)}
					{#if author.avatar}<img
							class="preset-avatar"
							class:stacked={index > 0}
							src={author.avatar}
							alt=""
							loading="lazy" />{/if}
				{/each}
				<span>{authorNames}</span>
			</span>
		</div>
	</a>

	<div class="preset-stats">
		<span class="preset-reactions">
			<span class="preset-score" title="{upvotes} upvotes, {downvotes} downvotes"
				><i class="fas fa-thumbs-up"></i>{upvotes - downvotes}</span>
			{#if topReaction}
				<span class="preset-reaction" class:mine={topReaction.mine} title="Most used reaction"
					><EmoteIcon id={topReaction.emote} />{topReaction.count}</span>
			{/if}
		</span>
		<span class="preset-numbers">
			<span title="Downloads"><i class="fas fa-download"></i>{preset.downloadsCount}</span>
			<span title="Comments"><i class="fas fa-comment"></i>{preset.commentsCount}</span>
			{#if files.length}
				{@const toggleLabel = open ? 'Hide downloads' : 'Show downloads'}
				<button
					class="card-toggle"
					title={toggleLabel}
					aria-label={toggleLabel}
					aria-expanded={open}
					on:click={() => setOpen(!open)}>
					<i class="fas fa-chevron-{open ? 'up' : 'down'}"></i>
				</button>
			{/if}
		</span>
	</div>

	{#if open && files.length}
		<div
			class="preset-dropdown"
			bind:clientHeight={dropdownHeight}
			on:outroend={() => (dropdownHeight = 0)}
			transition:slide={{duration: 250, easing: cubicOut}}>
			<div class="dropdown-files">
				{#each files as file (file.id)}
					{@const part = partOfRootType(file.rootType)}
					<a class="dropdown-file" href={presetDownloadUrl(preset.id, file.id)} title="Download {file.name}.reesaber">
						<i class="{part.iconFa} df-icon" title={rootTypeNames[file.rootType] ?? part.label}></i>
						<span class="df-name">{file.name}</span>
						<span class="df-size">{formatFileSize(file.size)}</span>
						<i class="fas fa-download df-download"></i>
					</a>
				{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.preset-card {
		position: relative;
		display: flex;
		flex-direction: column;
		aspect-ratio: 1;
		min-width: 0;
		color: var(--preset-card-color, #fff);
	}

	.preset-card.raised {
		z-index: 5;
	}

	.preset-card.opening {
		cursor: progress;
	}

	.preset-card.opening .preset-cover {
		filter: brightness(0.75);
		transition: filter 0.2s ease;
	}

	.preset-card.morphing .card-surface {
		view-transition-name: preset-shell;
	}

	.preset-card.morphing .preset-cover {
		filter: none;
		view-transition-name: preset-media;
	}

	.preset-card.morphing .preset-name {
		view-transition-name: preset-title;
	}

	.preset-card.morphing .preset-author {
		view-transition-name: preset-authors;
	}

	.preset-card.morphing .preset-cover-badges,
	.preset-card.morphing .preset-seen,
	.preset-card.morphing .preset-removed {
		visibility: hidden;
	}

	.card-surface {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		bottom: calc(-1 * var(--dropdown-height));
		border-radius: 12px;
		overflow: hidden;
		border: var(--preset-card-border, none);
		background-color: var(--preset-card-background, black);
		backdrop-filter: var(--preset-card-backdrop, none);
		-webkit-backdrop-filter: var(--preset-card-backdrop, none);
		box-shadow: var(--preset-card-shadow, 0 4px 10px rgba(0, 0, 0, 0.4));
		transition: box-shadow 0.3s ease;
		pointer-events: none;
	}

	.preset-card.raised .card-surface {
		box-shadow: 0 6px 18px rgb(0 0 0 / calc(85% * var(--presets-shade, 1)));
	}

	.cinematics-canvas {
		position: absolute;
		top: 0.6em;
		left: 0.6em;
		right: 0.6em;
		filter: blur(2.2em) opacity(0.9) saturate(90%);
		transform: scale(1.4) translateZ(0);
		opacity: var(--preset-card-glow, 1);
	}

	.cinematics-image {
		position: absolute;
		inset: 0;
		background-size: cover;
		background-position: center;
		transition: opacity 0.4s;
	}

	.cinematics-image.pending {
		opacity: 0;
	}

	.card-main {
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1;
		gap: 0.45em;
		padding: 0.6em 0.6em 0.45em;
		min-width: 0;
		min-height: 0;
		color: inherit;
	}

	.preset-cover {
		position: relative;
		flex: 1;
		min-height: 0;
		border-radius: 8px;
		overflow: hidden;
		background: #222;
		color: #fff;
	}

	.preset-cover.scrubbable {
		touch-action: pan-y pinch-zoom;
	}

	.preset-cover img,
	.preset-cover video,
	.preset-cover canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.preset-cover .preview-animation {
		opacity: 0;
		transition: opacity 0.2s;
	}

	.preset-cover .preview-animation.loaded {
		opacity: 1;
	}

	.preset-cover .preview-frames {
		animation: preview-in 0.15s ease-out;
	}

	.preset-cover .preview-frames.held {
		visibility: hidden;
	}

	@keyframes preview-in {
		from {
			opacity: 0;
		}
	}

	.preview-progress {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 2px;
		background: var(--beatleader-primary, #ff1f6b);
		transform-origin: left;
		transition: transform 0.1s linear;
		opacity: 0;
		animation: progress-in 0.2s 0.15s forwards;
	}

	@keyframes progress-in {
		to {
			opacity: 0.9;
		}
	}

	.preset-cover-placeholder {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 2.5em;
		color: #ffffff40;
		background: linear-gradient(135deg, #ff1f6b33, #1f8bff33);
	}

	.preset-cover-badges {
		position: absolute;
		top: 0.4em;
		left: 0.4em;
		display: flex;
		gap: 0.25em;
	}

	.preset-badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.7em;
		height: 1.7em;
		border-radius: 50%;
		background: #000000a8;
		font-size: 0.8em;
	}

	.preset-seen {
		position: absolute;
		top: 0.4em;
		right: 0.4em;
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		padding: 0.15em 0.55em;
		border-radius: 1em;
		background: #000000a8;
		color: #ffffffb3;
		font-size: 0.75em;
		font-weight: 600;
	}

	.preset-seen.updated {
		background: var(--beatleader-primary, #ff1f6b);
		color: white;
	}

	.preset-cover img,
	.preset-cover video {
		transition: filter 0.2s;
	}

	.preset-card.seen:not(.open) .preset-cover img,
	.preset-card.seen:not(.open) .preset-cover video {
		filter: brightness(0.95) saturate(0.95);
	}

	.preset-removed {
		position: absolute;
		bottom: 0.4em;
		right: 0.4em;
		padding: 0.1em 0.5em;
		border-radius: 4px;
		background: #c0392b;
		font-size: 0.75em;
		font-weight: 600;
	}

	.preset-info {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.25em;
		min-width: 0;
		padding: 0 0.15em;
	}

	.preset-name {
		max-width: 100%;
		color: color-mix(in srgb, var(--preset-card-color, #fff) 80%, transparent);
		font-weight: 600;
		font-size: 1.2em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.preset-author {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		max-width: 100%;
		padding: 0.15em 0.45em 0.15em 0.2em;
		border-radius: 0.6em;
		background-color: rgb(32 32 32 / calc(45% * var(--presets-shade, 1)));
		font-size: 0.85em;
		color: color-mix(in srgb, var(--preset-card-color, #fff) 85%, transparent);
	}

	.preset-author span {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.preset-author:not(:has(img)) {
		padding-left: 0.45em;
	}

	.preset-avatar {
		width: 1.25em;
		height: 1.25em;
		border-radius: 50%;
		object-fit: cover;
		flex: none;
	}

	.preset-avatar.stacked {
		margin-left: -0.7em;
		box-shadow: 0 0 0 1.5px rgb(0 0 0 / 55%);
	}

	.preset-stats {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
		padding: 0.45em 0.7em;
		border-radius: 0 0 12px 12px;
		background-color: rgb(0 0 0 / calc(31% * var(--presets-shade, 1)));
		font-size: 0.9em;
	}

	.preset-card.raised .preset-stats {
		border-radius: 0;
	}

	.preset-reactions,
	.preset-numbers {
		display: flex;
		align-items: center;
		gap: 0.5em;
	}

	.preset-numbers {
		color: color-mix(in srgb, var(--preset-card-color, #fff) 70%, transparent);
	}

	.preset-numbers i {
		margin-right: 0.25em;
	}

	.preset-reaction,
	.preset-score {
		display: inline-flex;
		align-items: center;
		gap: 0.2em;
	}

	.preset-score {
		gap: 0.3em;
		font-weight: 600;
	}

	.preset-score i {
		color: #3fb950;
	}

	.preset-reaction.mine {
		color: var(--beatleader-primary);
	}

	.card-toggle {
		display: none;
		padding: 0 0.2em;
		border: none;
		background: none;
		color: inherit;
		font-size: 1em;
		cursor: pointer;
	}

	.card-toggle i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		margin: 0;
	}

	@media (hover: none) {
		.card-toggle {
			display: inline-flex;
			align-items: center;
		}
	}

	.preset-dropdown {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
	}

	.dropdown-files {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
		max-height: 16em;
		overflow-y: auto;
		padding: 0.4em 0.4em 0.5em;
		scrollbar-width: thin;
	}

	.dropdown-file {
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.35em 0.6em;
		border-radius: 12px;
		background-color: rgb(0 0 0 / calc(41% * var(--presets-shade, 1)));
		color: var(--preset-card-color, #fff);
		font-size: 0.85em;
		transition: background-color 0.15s;
	}

	.dropdown-file:hover {
		background-color: rgb(71 71 71 / calc(63% * var(--presets-shade, 1)));
		color: var(--preset-card-color, #fff);
	}

	.df-icon {
		width: 1.1em;
		text-align: center;
		opacity: 0.8;
	}

	.df-name {
		flex: 1;
		min-width: 0;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.df-size {
		flex: none;
		color: color-mix(in srgb, var(--preset-card-color, #fff) 55%, transparent);
		font-size: 0.9em;
	}

	.df-download {
		flex: none;
		color: var(--beatleader-primary);
	}

	:global(html.preset-morph nav.ssr-page-container) {
		view-transition-name: preset-nav;
	}

	:global(html.preset-morph::view-transition-group(*)) {
		animation-duration: 0.45s;
		animation-timing-function: cubic-bezier(0.2, 0, 0, 1);
	}

	:global(html.preset-morph::view-transition-group(preset-nav)) {
		z-index: 1;
	}

	:global(html.preset-morph::view-transition-old(preset-media)),
	:global(html.preset-morph::view-transition-new(preset-media)) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	:global(html.preset-morph::view-transition-old(preset-shell)),
	:global(html.preset-morph::view-transition-new(preset-shell)) {
		width: 100%;
		height: 100%;
		object-fit: none;
		object-position: left top;
	}

	:global(html.preset-morph::view-transition-old(preset-shell)),
	:global(html.preset-morph::view-transition-old(root)) {
		animation: 0.2s ease-out both preset-morph-out;
	}

	:global(html.preset-morph::view-transition-new(preset-shell)),
	:global(html.preset-morph::view-transition-new(root)) {
		animation: 0.3s 0.15s ease-out both preset-morph-in;
	}

	@keyframes -global-preset-morph-out {
		to {
			opacity: 0;
		}
	}

	@keyframes -global-preset-morph-in {
		from {
			opacity: 0;
		}
	}
</style>
