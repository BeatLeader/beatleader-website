<script>
	import {onDestroy} from 'svelte';
	import {navigate} from 'svelte-routing';
	import {reeApi, isVideoLink, presetParts, flagsToList} from '../../utils/reesabers';
	import EmoteIcon from './EmoteIcon.svelte';
	import Spinner from '../Common/Spinner.svelte';

	export let presetId;
	export let ownerId;
	export let ownerName;
	export let remixOf = null;

	const LOADED = 20;
	const NARROW_SHOWN = 6;

	const BOX = 0.8 + 1.1 * (1.4 + 0.6) + 0.8;
	const ROW = 4.4;
	const GAP = 0.3;
	const BOX_GAP = 0.8;
	const MAX_EXTRA_GAP = 1;

	let remix = null;
	let byAuthor = [];
	let trending = [];
	let loading = true;
	let requestId = 0;
	let loadedFor = null;
	let failed = new Set();

	let column;
	let height = 0;
	let fontSize = 16;
	let authorShown = 0;
	let trendingShown = 0;
	let gap = GAP;

	const narrowQuery = window.matchMedia('(max-width: 900px)');
	let narrow = narrowQuery.matches;
	const onNarrowChange = e => (narrow = e.matches);
	narrowQuery.addEventListener('change', onNarrowChange);
	onDestroy(() => narrowQuery.removeEventListener('change', onNarrowChange));

	$: load(presetId, ownerId, remixOf?.id);
	$: if (column) fontSize = parseFloat(getComputedStyle(column).fontSize) || 16;
	$: ({authorShown, trendingShown, gap} = layout(byAuthor, trending, !!remix, narrow, height, fontSize));
	$: sections = [
		{title: 'Remix of', items: remix ? [remix] : [], showAuthor: true},
		{title: `More from ${ownerName}`, items: byAuthor.slice(0, authorShown), showAuthor: false},
		{title: 'Trending presets', items: trending.slice(0, trendingShown), showAuthor: true},
	].filter(section => section.items.length);

	async function load(presetId, ownerId, remixId) {
		const loadKey = `${presetId}|${ownerId}|${remixId}`;
		if (loadKey === loadedFor) return;
		loadedFor = loadKey;
		const id = ++requestId;
		loading = true;
		const [authorResult, trendingResult, remixResult] = await Promise.all([
			reeApi('GET', `reepresets?player=${encodeURIComponent(ownerId)}&sort=top&count=${LOADED + 1}`).catch(() => null),
			reeApi('GET', `reepresets?sort=trending&count=${LOADED + 1}`).catch(() => null),
			remixId ? reeApi('GET', `reepreset/${remixId}`).catch(() => null) : null,
		]);
		if (id !== requestId) return;

		remix = remixResult?.status === 0 ? remixResult : null;
		const shown = p => p.id !== presetId && p.id !== remix?.id;
		byAuthor = (authorResult?.data ?? []).filter(p => shown(p) && p.status === 0).slice(0, LOADED);
		trending = (trendingResult?.data ?? []).filter(p => shown(p) && p.owner.id !== ownerId).slice(0, LOADED);
		loading = false;
	}

	const fits = space => Math.max(0, Math.floor((space - BOX + GAP) / (ROW + GAP)));
	const boxHeight = rows => BOX + rows * (ROW + GAP) - GAP;

	function layout(byAuthor, trending, remixShown, narrow, height, fontSize) {
		if (narrow) {
			const authorShown = Math.min(byAuthor.length, NARROW_SHOWN);
			return {authorShown, trendingShown: Math.min(trending.length, NARROW_SHOWN - authorShown), gap: GAP};
		}

		const space = (height - 1) / fontSize - (remixShown ? boxHeight(1) + BOX_GAP : 0);
		const authorShown = Math.min(byAuthor.length, fits(space));
		const rest = authorShown ? space - boxHeight(authorShown) - BOX_GAP : space;
		const trendingShown = Math.min(trending.length, fits(rest));

		const boxes = [authorShown, trendingShown].filter(Boolean);
		const used = boxes.reduce((sum, rows) => sum + boxHeight(rows), 0) + (boxes.length - 1) * BOX_GAP;
		const gaps = boxes.reduce((sum, rows) => sum + rows - 1, 0);
		const extra = gaps ? Math.min((space - used) / gaps, MAX_EXTRA_GAP) : 0;

		return {authorShown, trendingShown, gap: GAP + Math.max(extra, 0)};
	}

	const thumbnail = (item, failed) => [item.coverLink, item.previewStill].find(link => link && !failed.has(link)) ?? null;
	const fail = link => (failed = new Set(failed).add(link));
</script>

<div class="side-column" bind:this={column} bind:clientHeight={height} style:--side-gap="{gap}em">
	{#if loading}
		<div class="side-box content-box side-loading"><Spinner /></div>
	{:else}
		{#each sections as section}
			<div class="side-box content-box">
				<h2 class="side-title" title={section.title}>{section.title}</h2>
				<div class="side-list">
					{#each section.items as item (item.id)}
						{@const thumb = thumbnail(item, failed)}
						<a
							class="side-preset"
							href="/reepreset/{item.id}"
							on:click|preventDefault={() => navigate(`/reepreset/${item.id}`)}>
							<span class="side-cover">
								{#if thumb && isVideoLink(thumb)}
									<!-- svelte-ignore a11y_media_has_caption -->
									<video src="{thumb}#t=0.5" muted preload="metadata" playsinline on:error={() => fail(thumb)}></video>
								{:else if thumb}
									<img src={thumb} alt="" loading="lazy" on:error={() => fail(thumb)} />
								{:else}
									<i class="fas fa-wand-magic-sparkles"></i>
								{/if}
							</span>
							<span class="side-info">
								<span class="side-name" title={item.name}>{item.name}</span>
								{#if section.showAuthor}
									<span class="side-author">{item.owner.name}</span>
								{/if}
								<span class="side-stats">
									<span class="side-parts">
										{#each flagsToList(item.parts, presetParts) as part}<i class={part.iconFa} title={part.label}></i
											>{/each}
									</span>
									<span class="side-stat" title="{item.upvotes ?? 0} upvotes, {item.downvotes ?? 0} downvotes"
										><i class="fas fa-thumbs-up"></i>{(item.upvotes ?? 0) - (item.downvotes ?? 0)}</span>
									{#if item.reactions[0]}
										<span class="side-stat" title="Most used reaction"
											><EmoteIcon id={item.reactions[0].emote} size="1.1em" /></span>
									{/if}
									<span class="side-stat" title="Downloads"><i class="fas fa-download"></i>{item.downloadsCount}</span>
								</span>
							</span>
						</a>
					{/each}
				</div>
			</div>
		{/each}
	{/if}
</div>

<style>
	.side-column {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		overflow: hidden;
	}

	.side-box {
		padding: 0.8em;
		border-radius: 12px;
		background: var(--foreground);
		box-shadow: 0 2px 10px rgb(0 0 0 / 33%);
	}

	.side-box:last-child {
		flex: 1;
	}

	.side-loading {
		display: flex;
		justify-content: center;
	}

	.side-title {
		margin: 0 0 0.6em;
		font-size: 1.1em;
		line-height: 1.4;
		font-weight: 700;
		text-transform: none;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.side-list {
		display: flex;
		flex-direction: column;
		gap: var(--side-gap, 0.3em);
	}

	.side-preset {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.6em;
		height: 4.4em;
		padding: 0.3em;
		border-radius: 8px;
		color: inherit;
		transition: background-color 0.15s;
	}

	.side-preset:hover {
		background-color: color-mix(in srgb, var(--textColor, white) 7%, transparent);
		color: inherit;
	}

	.side-cover {
		position: relative;
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 6.4em;
		aspect-ratio: 16 / 9;
		border-radius: 6px;
		overflow: hidden;
		background: linear-gradient(135deg, #ff1f6b33, #1f8bff33);
		color: color-mix(in srgb, var(--textColor, white) 25%, transparent);
	}

	.side-cover img,
	.side-cover video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.side-info {
		display: flex;
		flex-direction: column;
		gap: 0.1em;
		min-width: 0;
		line-height: 1.3;
	}

	.side-name,
	.side-author {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.side-name {
		font-weight: 600;
	}

	.side-author,
	.side-stats {
		font-size: 0.8em;
		color: color-mix(in srgb, var(--textColor, white) 64%, transparent);
	}

	.side-stats {
		display: flex;
		align-items: center;
		gap: 0.6em;
	}

	.side-parts {
		display: flex;
		gap: 0.35em;
	}

	.side-stat {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
	}

	@media screen and (max-width: 900px) {
		.side-column {
			position: static;
		}
	}

	@media screen and (max-width: 767px) {
		.side-box {
			border-radius: 0;
		}
	}
</style>
