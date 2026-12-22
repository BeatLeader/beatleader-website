<script>
	import {onDestroy} from 'svelte';
	import {fly} from 'svelte/transition';
	import {navigate} from 'svelte-routing';
	import ContentBox from '../../Common/ContentBox.svelte';
	import Button from '../../Common/Button.svelte';
	import createPlayerStreamStore, {streamPermission} from '../../../stores/beatleader/player-stream';
	import {configStore} from '../../../stores/config';
	import {formatNumber} from '../../../utils/format';
	import {getDiffNameColor, getHumanDiffInfo, starsToBackgroundColor, starsToColor} from '../../../utils/beatleader/format';
	import {openReplay, replayerLiveLink} from '../../../utils/replay-overlay';

	export let playerId;
	export let richPresence;
	export let viewPermissions = null;
	export let isOwner = false;

	const stream = createPlayerStreamStore();

	// the sockets' EventType
	const EVENTS = {
		0: {label: 'Miss', icon: 'fas fa-xmark', color: '#ff5c5c'},
		1: {label: 'Bad cut', icon: 'fas fa-slash', color: '#ff9a3c'},
		2: {label: 'Bomb', icon: 'fas fa-bomb', color: '#d68cff'},
		3: {label: 'Wall', icon: 'fas fa-road-barrier', color: '#ffd24d'},
		4: {label: 'Pause', icon: 'fas fa-pause', color: '#9fd3ff'},
	};
	const ENDINGS = {Clear: 'Cleared', Fail: 'Failed', Restart: 'Restarted', Quit: 'Quit', Practice: 'Practice', Unknown: 'Ended'};
	const FLOAT_MS = 1800;
	const MERGE_MS = 800;
	// % of the timeline
	const MERGE_X = 6;

	// richPresence.activityStatus: 0 offline, 1 online, 2 playing
	$: wantsStream = !!playerId && (richPresence?.activityStatus === 1 || richPresence?.activityStatus === 2);
	$: if (wantsStream) stream.connect(playerId);
	else stream.disconnect();

	$: status = $stream.status;
	$: shown = status ? status !== 'offline' : wantsStream;
	$: map = $stream.map;
	$: song = map?.Song;
	$: diff = map?.Difficulty;
	$: cover = song?.CoverImage || song?.FullCoverImage;
	$: leaderboardUrl = map?.Id ? `/leaderboard/global/${map.Id}` : null;
	$: ending = ENDINGS[status] ?? null;
	$: paused = status === 'paused';
	$: playingStatus = status === 'playing' || status === 'startedMap';
	$: running = $stream.connected && playingStatus;
	$: inMap = !!map && status !== 'online';
	$: duration = song?.Duration ?? 0;
	$: ctx = $stream.context;
	$: accuracy = inMap && Number.isFinite(ctx?.Accuracy) ? ctx.Accuracy * 100 : null;
	$: pp = ctx?.Pp > 0 ? ctx.Pp : null;
	$: mistakes = ctx?.Mistakes ?? 0;
	$: fillColor = (diff?.DifficultyName && getDiffNameColor(diff.DifficultyName)) || 'var(--beatleader-primary)';
	$: diffInfo = diff?.DifficultyName ? getHumanDiffInfo({type: diff.ModeName, diff: diff.DifficultyName}) : null;
	$: diffStars = diff?.Stars > 0 ? diff.Stars : null;
	$: diffBg = diffInfo ? starsToBackgroundColor({...diffInfo, stars: diffStars}, $configStore) : null;
	$: diffFg = diffInfo ? starsToColor({...diffInfo, stars: diffStars}, $configStore) : null;

	$: inGame = playingStatus || paused || (status === null && richPresence?.activityStatus === 2);
	// a level end leaves the player on the results screen, in the menus
	$: badge = paused
		? {text: 'Paused', cls: 'game'}
		: ending
			? {text: ending, cls: 'menus'}
			: inGame
				? {text: 'In Game', cls: 'game playing'}
				: {text: 'In Menus', cls: 'menus'};

	$: canWatch = !!playerId && (isOwner || (streamPermission(viewPermissions) !== 'private' && !$stream.forbidden));
	$: liveUrl = playerId ? replayerLiveLink(playerId) : null;
	$: viewers = Number.isFinite($stream.viewers) ? $stream.viewers : null;

	// messages come with note batches: the clock runs on between them and never steps back a little
	let now = performance.now();
	let ticker = null;
	let heldTime = 0;
	$: if (running && inMap && !ticker) ticker = setInterval(() => (now = performance.now()), 250);
	else if (!(running && inMap) && ticker) stopTicker();
	$: songTime = currentSongTime($stream.clock, now, running, duration);
	$: progress = duration > 0 ? Math.min(songTime / duration, 1) : 0;

	function currentSongTime(clock, now, running, duration) {
		if (!clock) return (heldTime = 0);
		let t = clock.time + (running ? Math.max(0, now - clock.at) / 1000 : 0);
		if (duration > 0) t = Math.min(t, duration);
		if (t < heldTime && heldTime - t < 2) t = heldTime;
		return (heldTime = t);
	}

	function stopTicker() {
		clearInterval(ticker);
		ticker = null;
	}

	$: markers = inMap && duration > 0 ? $stream.events.filter(e => e.Event !== 4).map(e => ({id: e.id, x: Math.min(100, (e.AtTime / duration) * 100), color: EVENTS[e.Event]?.color ?? '#fff'})) : [];

	// each event rises once from its point on the timeline; close ones join the float still rising
	let floating = [];
	let lastEventId = 0;
	$: spawnEvents($stream.events);

	function spawnEvents(events) {
		const fresh = events.filter(e => e.id > lastEventId);
		if (!fresh.length) return;
		lastEventId = fresh[fresh.length - 1].id;
		if (!inMap) return;
		for (const e of fresh) {
			const type = EVENTS[e.Event] ?? {label: '', icon: 'fas fa-bolt', color: '#fff'};
			const x = duration > 0 && Number.isFinite(e.AtTime) ? Math.min(100, (e.AtTime / duration) * 100) : progress * 100;
			const now = performance.now();
			const last = floating[floating.length - 1];
			if (last && now - last.born < MERGE_MS && Math.abs(last.x - x) < MERGE_X) {
				if (last.items.length < 4) floating = floating.map(f => (f === last ? {...f, items: [...f.items, type]} : f));
				continue;
			}
			floating = [...floating, {id: e.id, x, born: now, items: [type]}];
			setTimeout(() => (floating = floating.filter(f => f.id !== e.id)), FLOAT_MS);
		}
	}

	function formatTime(seconds) {
		if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
		const m = Math.floor(seconds / 60);
		const s = Math.floor(seconds % 60);
		return `${m}:${s.toString().padStart(2, '0')}`;
	}

	onDestroy(() => {
		stopTicker();
		stream.disconnect();
	});
</script>

{#if shown}
	<ContentBox cls="live-status-box" background="#000000">
		<div class="live-card" in:fly|global={{y: 20, duration: 300}}>
			{#if cover}
				<div class="cinematics">
					<div class="cinematics-canvas">
						<div class="cinematics-image" style="background-image: url({cover})"></div>
					</div>
				</div>
			{/if}

			<div class="live-header" class:compact={!inMap}>
				{#if inMap && cover}
					<a class="live-cover" href={leaderboardUrl} on:click|preventDefault={() => leaderboardUrl && navigate(leaderboardUrl)} title="Open the leaderboard">
						<img src={cover} alt="" />
					</a>
				{:else}
					<div class="live-cover placeholder"><i class="fas fa-vr-cardboard"></i></div>
				{/if}

				<div class="live-main">
					<span class="live-badge {badge.cls}">
						<span class="dot"></span>{badge.text}
						{#if viewers !== null}<span class="live-viewers" title="Watching now">{viewers}</span>{/if}
					</span>
					{#if inMap && song}
						<h1 class="live-title">
							<a href={leaderboardUrl} on:click|preventDefault={() => leaderboardUrl && navigate(leaderboardUrl)} title={song.Name}>{song.Name}</a>
							{#if song.SubName}<span class="subname">{song.SubName}</span>{/if}
						</h1>
						<span class="live-author">{song.Author}</span>
						<span class="live-mapper">Mapped by <span class="name">{song.Mapper}</span></span>
					{:else if inMap || inGame}
						<h1 class="live-title">Playing a map</h1>
					{:else}
						<h1 class="live-title">Beat Saber</h1>
					{/if}
				</div>

				<div class="live-side">
					{#if accuracy != null}
						<div class="live-acc" title="Accuracy">
							<span class="value">{formatNumber(accuracy, 2)}<span class="pct">%</span></span>
							<span class="label">
								{#if pp}<span class="pp">{formatNumber(pp, 2)}pp</span> ·{/if}
								{mistakes ? `${mistakes} ${mistakes == 1 ? 'mistake' : 'mistakes'}` : 'Full combo'}
							</span>
						</div>
					{/if}
					{#if canWatch}
						<Button url={liveUrl} urltarget="_blank" iconFa="fas fa-play" label="Watch" type="primary" noMargin={true} title="Watch the live stream" on:click={() => openReplay(liveUrl, {app: false})} />
					{/if}
				</div>
			</div>

			{#if inMap}
				<div class="live-band">
					{#if diffInfo}
						<div class="live-diff">
							<span class="diff-pill" style="background-color: {diffBg}; color: {diffFg}">
								<span>{diffInfo.fullName}</span>
								{#if diffStars}<span class="stars">{formatNumber(diffStars, 2)}<span class="star">★</span></span>{/if}
							</span>
						</div>
					{/if}
					<span class="live-time">{formatTime(songTime)}</span>
					<div class="live-timeline">
						<div class="live-track">
							<div class="live-fill" style="width: {progress * 100}%; background-color: {fillColor}"></div>
							{#each markers as m (m.id)}
								<span class="live-marker" style="left: {m.x}%; background-color: {m.color}"></span>
							{/each}
						</div>
						{#each floating as f (f.id)}
							<div class="live-event" style="left: {f.x}%" title={f.items.map(it => it.label).join(', ')}>
								{#each f.items as it}
									<i class={it.icon} style="color: {it.color}"></i>
								{/each}
								{#if f.items.length == 1}<span>{f.items[0].label}</span>{/if}
							</div>
						{/each}
					</div>
					<span class="live-time">{formatTime(duration)}</span>
				</div>
			{/if}
		</div>
	</ContentBox>
{/if}

<style>
	:global(.content-box.live-status-box) {
		padding: 0;
		border-radius: 12px;
		overflow: hidden;
	}

	.live-card {
		position: relative;
		display: flex;
		flex-direction: column;
	}

	.cinematics {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.cinematics-canvas {
		position: absolute;
		inset: 0;
		filter: blur(5em) opacity(0.5) saturate(250%);
		transform: scale(1.1) translateZ(0);
		pointer-events: none;
	}

	.cinematics-image {
		position: absolute;
		width: 100%;
		height: 100%;
		background-size: cover;
		background-position: center;
	}

	.live-header {
		position: relative;
		display: flex;
		align-items: stretch;
		gap: 0.8em;
		padding: 0.5em;
	}

	.live-cover {
		position: relative;
		flex: none;
		width: 7.5em;
		aspect-ratio: 1;
		border-radius: 8px;
		overflow: hidden;
		z-index: 1;
	}

	.live-cover img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		background: #222;
	}

	.live-cover.placeholder {
		display: flex;
		align-items: center;
		justify-content: center;
		background-color: #ffffff12;
		color: #ffffff80;
		font-size: 1.6em;
	}

	.live-header.compact .live-cover {
		width: 3.4em;
		font-size: 1em;
	}

	.live-main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.15em;
		z-index: 1;
	}

	.live-badge {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.15em 0.55em;
		border-radius: 0.6em;
		background-color: #20202073;
		color: #ffffffb0;
		font-size: 0.75em;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.live-badge .dot {
		width: 0.55em;
		height: 0.55em;
		border-radius: 50%;
		background-color: currentColor;
	}

	/* Steam's status colours */
	.live-badge.menus {
		color: #90ba3c;
	}

	.live-badge.game {
		color: #57cbde;
	}

	.live-badge.playing .dot {
		box-shadow: 0 0 6px currentColor;
		animation: live-pulse 1.5s ease-in-out infinite;
	}

	.live-viewers {
		margin-left: 0.15em;
		padding-left: 0.5em;
		border-left: 1px solid #ffffff33;
		color: #ffffffa3;
		font-weight: 500;
		letter-spacing: normal;
	}

	.live-viewers::before {
		content: '\25CF';
		margin-right: 0.35em;
		font-size: 0.7em;
		vertical-align: 0.15em;
		color: #ffffff66;
	}

	@keyframes live-pulse {
		50% {
			opacity: 0.35;
		}
	}

	.live-title {
		margin: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		text-transform: none;
		letter-spacing: normal;
		line-height: 1.3;
		font-size: 1.3em;
		font-weight: 600;
		color: #ffffffcc !important;
	}

	.live-title a {
		color: inherit !important;
	}

	.live-title a:hover {
		text-decoration: underline;
	}

	.live-title .subname {
		margin-left: 0.3em;
		color: #ffffff93;
		font-size: 0.65em;
		font-weight: 400;
	}

	.live-author {
		color: #ffffffa3;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.live-mapper {
		color: #ffffff80;
		font-size: 0.9em;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.live-mapper .name {
		color: #ffffffb8;
	}

	.live-side {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		justify-content: center;
		gap: 0.6em;
		z-index: 1;
	}

	.live-acc {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		line-height: 1.1;
	}

	.live-acc .value {
		font-size: 2em;
		font-weight: 700;
		color: #ffffffe6;
		font-variant-numeric: tabular-nums;
	}

	.live-acc .pct {
		margin-left: 0.05em;
		font-size: 0.55em;
		color: #ffffffa3;
	}

	.live-acc .label {
		font-size: 0.8em;
		color: #ffffff99;
		white-space: nowrap;
	}

	.live-acc .pp {
		color: var(--ppColour, #c9b0ff);
	}

	.live-band {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.6em;
		min-height: 2.4em;
		padding: 0.3em 0.8em 0.3em 0.5em;
		border-radius: 0 0 12px 12px;
		background-color: #0000004f;
		z-index: 1;
	}

	.live-diff {
		flex: none;
		font-size: 0.85em;
	}

	.diff-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.15em 0.7em;
		border-radius: 0.8em;
		font-weight: 600;
		line-height: 1.2;
		white-space: nowrap;
	}

	.diff-pill .stars {
		display: inline-flex;
		align-items: center;
	}

	.diff-pill .star {
		margin-left: 0.1em;
		line-height: 1;
	}

	.live-time {
		flex: none;
		min-width: 2.6em;
		font-size: 0.8em;
		color: #ffffffa3;
		font-variant-numeric: tabular-nums;
		text-align: center;
	}

	.live-timeline {
		position: relative;
		flex: 1;
		height: 1em;
		display: flex;
		align-items: center;
	}

	.live-track {
		position: relative;
		width: 100%;
		height: 0.3em;
		border-radius: 0.15em;
		background-color: #ffffff1f;
		overflow: hidden;
	}

	.live-fill {
		height: 100%;
		border-radius: 0.15em;
		transition: width 0.25s linear;
	}

	.live-marker {
		position: absolute;
		top: 0;
		width: 2px;
		height: 100%;
		margin-left: -1px;
		opacity: 0.9;
	}

	.live-event {
		position: absolute;
		bottom: 50%;
		display: flex;
		align-items: center;
		gap: 0.3em;
		padding: 0.15em 0.45em;
		border-radius: 0.6em;
		background-color: #000000b0;
		font-size: 0.8em;
		font-weight: 600;
		white-space: nowrap;
		pointer-events: none;
		transform: translateX(-50%);
		animation: live-event-rise 1.8s ease-out forwards;
	}

	.live-event span {
		color: #ffffffd0;
	}

	@keyframes live-event-rise {
		0% {
			transform: translate(-50%, 0.6em) scale(0.7);
			opacity: 0;
		}
		12% {
			transform: translate(-50%, -0.4em) scale(1);
			opacity: 1;
		}
		70% {
			opacity: 1;
		}
		100% {
			transform: translate(-50%, -3.2em) scale(1);
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.live-event {
			animation-duration: 0.01s;
			animation-delay: 1.6s;
			animation-fill-mode: forwards;
		}
		.live-badge.playing .dot {
			animation: none;
		}
	}

	@media screen and (max-width: 767px) {
		.live-header {
			padding: 0.4em;
			gap: 0.5em;
		}

		.live-cover {
			width: 5em;
		}

		.live-title {
			font-size: 1.1em;
		}

		.live-author,
		.live-mapper {
			font-size: 0.85em;
		}

		.live-acc .value {
			font-size: 1.5em;
		}

		.live-band {
			flex-wrap: wrap;
			gap: 0.4em;
			padding: 0.3em 0.5em;
		}

		/* below the timeline: the floats rise from it */
		.live-diff {
			order: 1;
			flex-basis: 100%;
		}
	}
</style>
