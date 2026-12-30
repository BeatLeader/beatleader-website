<script>
	import {navigate} from 'svelte-routing';
	import {
		presetParts,
		presetTags,
		flagsToList,
		isVideoLink,
		presetDownloadUrl,
		presetAuthors,
		COLLABORATION,
		PRESET_VISIBILITY,
	} from '../../utils/reesabers';
	import {presetGlow} from '../../utils/presetGlow';
	import Button from '../Common/Button.svelte';
	import FormattedDate from '../Common/FormattedDate.svelte';
	import PresetVotes from './PresetVotes.svelte';

	export let preset;
	export let busy = false;
	export let voteBlocked = null;
	export let onPreview = () => {};
	export let onCopyLink = () => {};
	export let onEdit = () => {};
	export let onShare = () => {};
	export let onLeave = () => {};
	export let onLeaveAuthors = () => {};
	export let onModerate = () => {};
	export let onConfirm = () => {};
	export let onReport = null;

	const ICON_BUTTON = {animated: true, noMargin: true};

	let cinematicsCanvas;
	let glowRequest = 0;

	$: stillLink = preset.previewStill ?? null;
	$: coverImage = preset.coverLink && !isVideoLink(preset.coverLink) ? preset.coverLink : null;
	$: mainFile = preset.files[0];
	$: authors = presetAuthors(preset);
	$: invited = (preset.collaborators ?? []).filter(c => c.pending).map(c => c.player);
	$: name = preset.name ?? '';
	$: filterLinks = [
		...flagsToList(preset.parts, presetParts).map(part => ({
			...part,
			color: 'var(--beatleader-primary)',
			url: `/reepresets?parts=${part.bit}`,
			title: `More presets with ${part.label.toLowerCase()}`,
		})),
		...flagsToList(preset.tags, presetTags).map(tag => ({
			...tag,
			color: '#1f8bff',
			url: `/reepresets?tags=${tag.bit}`,
			title: `More ${tag.label.toLowerCase()} presets`,
		})),
	];

	$: drawCinematics(cinematicsCanvas, stillLink, coverImage);

	function drawCinematics(canvas, still, cover) {
		if (!canvas) return;
		const id = ++glowRequest;
		const context = canvas.getContext('2d');
		context.clearRect(0, 0, canvas.width, canvas.height);
		canvas.style.opacity = 0;

		const draw = source => {
			if (id !== glowRequest) return;
			context.drawImage(source, 0, 0, canvas.width, canvas.height);
			canvas.style.opacity = 1;
		};
		const load = (url, onLoad, onError) => {
			const image = new Image();
			image.crossOrigin = url === still ? 'anonymous' : null;
			image.onload = () => id === glowRequest && onLoad(image);
			image.onerror = () => id === glowRequest && onError?.();
			image.src = url;
		};
		const drawCover = () => cover && load(cover, draw);

		if (!still) return drawCover();
		load(
			still,
			image => {
				const glow = presetGlow(image);
				if (glow) load(glow, draw);
				else draw(image);
			},
			drawCover
		);
	}
</script>

<div class="preset-header-box leaderboard-header-box">
	<div class="pr-header">
		<div class="cinematics">
			<div class="cinematics-canvas" class:placeholder={!stillLink && !coverImage}>
				<canvas bind:this={cinematicsCanvas}></canvas>
			</div>
		</div>

		<div class="main-container">
			<div class="header-top-part">
				<h1 class="pr-title-line">
					<span class="pr-name {name.length > 40 ? 'name-long' : 'name-short'}">{name}</span>
				</h1>
				<div class="title-container">
					<div class="authors">
						{#each authors as author (author.id)}
							<a
								class="owner-pill"
								href="/u/{author.id}"
								on:click|preventDefault={() => navigate(`/u/${author.id}`)}
								title={authors.length > 1 ? (author.id === preset.owner.id ? 'Author, posted it' : 'Co-author') : 'Author'}>
								{#if author.avatar}<img src={author.avatar} alt="" />{/if}
								{author.name}
							</a>
						{/each}
						{#each invited as player (player.id)}
							<a
								class="owner-pill invited"
								href="/u/{player.id}"
								on:click|preventDefault={() => navigate(`/u/${player.id}`)}
								title="Invited as a co-author, hasn't answered yet. Only you, the owner and other collaborators see this">
								{#if player.avatar}<img src={player.avatar} alt="" />{/if}
								{player.name}
								<i class="fas fa-hourglass-half"></i>
							</a>
						{/each}
					</div>
					<div class="status-and-type">
						{#if preset.canModerate && preset.openReports}
							<a
								class="pr-status"
								style:--status-color="#c0392b"
								href="/moderation/reports"
								title="Open reports on this preset"
								on:click|preventDefault={() => navigate('/moderation/reports')}>
								<i class="fas fa-flag"></i>
								{preset.openReports} report{preset.openReports === 1 ? '' : 's'}
							</a>
						{/if}
						{#if preset.status === 1}
							<span class="pr-status" style:--status-color="#c0392b" title="Only its owner and moderators can see it">
								<i class="fas fa-ban"></i> Removed
							</span>
						{/if}
						{#if preset.visibility === PRESET_VISIBILITY.private}
							<span
								class="pr-status"
								style:--status-color="#d2d2d2"
								title="Only its owner, the players it's shared with and moderators can open it">
								<i class="fas fa-lock"></i> Private
							</span>
						{:else if preset.visibility === PRESET_VISIBILITY.link}
							<span
								class="pr-status"
								style:--status-color="#d2d2d2"
								title="Opens for anyone with the link, not listed anywhere">
								<i class="fas fa-link"></i> Link only
							</span>
						{/if}
						{#if preset.canManage && preset.sharesCount}
							<button class="pr-status" style:--status-color="#3fa7ff" title="See who has access" on:click={onShare}>
								<i class="fas fa-user-group"></i>
								Shared with {preset.sharesCount}
								{preset.sharesCount === 1 ? 'player' : 'players'}
							</button>
						{:else if preset.shared && !preset.canManage}
							<span
								class="pr-status"
								style:--status-color="#3fa7ff"
								title="{preset.owner.name} shared it with you{preset.canEdit ? ', you can edit it' : ''}">
								<i class="fas {preset.canEdit ? 'fa-user-pen' : 'fa-user-group'}"></i>
								Shared with you{preset.canEdit ? ' to edit' : ''}
							</span>
						{/if}
						{#if preset.pendingDiscordOwner}
							{@const discordName = preset.pendingDiscordOwner.name ?? preset.pendingDiscordOwner.id}
							<span
								class="pr-status"
								style:--status-color="#5865f2"
								title="Imported from a Discord post by {discordName}. It becomes theirs once they link that Discord account to BeatLeader">
								<i class="fab fa-discord"></i>
								{discordName}, not on BeatLeader yet
							</span>
						{/if}
						{#each filterLinks as link}
							<a
								class="pr-status"
								style:--status-color={link.color}
								href={link.url}
								title={link.title}
								on:click|preventDefault={() => navigate(link.url)}>
								<i class={link.iconFa}></i>
								{link.label}
							</a>
						{/each}
						{#if preset.modVersion}
							<span class="pr-status" style:--status-color="#d2d2d2" title="Needs this ReeSabers version or newer">
								<i class="fas fa-code-branch"></i> v{preset.modVersion}+
							</span>
						{/if}
					</div>
					<span class="pr-dates">
						<span>Posted <FormattedDate date={preset.timeposted} /></span>
						{#if preset.timeupdated - preset.timeposted > 60}
							<span>Updated <FormattedDate date={preset.timeupdated} /></span>
						{/if}
						<span title="Downloads"><i class="fas fa-download"></i> {preset.downloadsCount}</span>
						<span title="Comments"><i class="fas fa-comment"></i> {preset.commentsCount}</span>
					</span>
				</div>
			</div>

			<div class="header-bottom-part">
				<div class="icons-container">
					{#if mainFile}
						<Button
							iconFa="fas fa-download"
							title={preset.files.length > 1
								? `Download ${mainFile.name}, the other variants are below`
								: `Download ${mainFile.name}.reesaber`}
							url={presetDownloadUrl(preset.id, mainFile.id)}
							onlyurl={true}
							bgColor="var(--beatleader-primary)"
							color="white"
							noMargin={true} />
					{/if}
					<Button {...ICON_BUTTON} iconFa="fas fa-cube" title="Preview in 3D" on:click={onPreview} />
					<Button {...ICON_BUTTON} iconFa="fas fa-link" title="Copy the link" on:click={onCopyLink} />
					{#if preset.canManage}
						<Button {...ICON_BUTTON} iconFa="fas fa-user-plus" title="Share: who can open it" on:click={onShare} />
					{/if}
					{#if preset.canEdit}
						<Button
							{...ICON_BUTTON}
							iconFa="fas fa-pen"
							title={preset.moderatorEdit ? 'Edit as a moderator' : 'Edit'}
							disabled={busy}
							on:click={onEdit} />
					{/if}
					{#if preset.canManage || preset.canModerate}
						<Button
							{...ICON_BUTTON}
							iconFa="fas {preset.commentsLocked ? 'fa-lock-open' : 'fa-lock'}"
							title={preset.commentsLocked ? 'Unlock comments' : 'Lock comments'}
							disabled={busy}
							on:click={() => onModerate(preset.commentsLocked ? 'unlock' : 'lock')} />
					{/if}
					{#if preset.canModerate}
						{#if preset.status === 1}
							<Button
								{...ICON_BUTTON}
								iconFa="fas fa-rotate-left"
								title="Restore"
								type="green"
								disabled={busy}
								on:click={() => onModerate('restore')} />
						{:else}
							<Button
								{...ICON_BUTTON}
								iconFa="fas fa-ban"
								title="Remove"
								type="lessdanger"
								disabled={busy}
								on:click={() => onConfirm('remove')} />
						{/if}
					{/if}
					{#if onReport}
						<Button
							{...ICON_BUTTON}
							iconFa="fas fa-flag"
							title={preset.reported ? 'You reported it, report again to update your report' : 'Report to moderators'}
							type={preset.reported ? 'lessdanger' : 'default'}
							on:click={onReport} />
					{/if}
					{#if preset.shared && !preset.canManage}
						<Button
							{...ICON_BUTTON}
							iconFa="fas fa-right-from-bracket"
							title="Leave: give your access back"
							disabled={busy}
							on:click={onLeave} />
					{/if}
					{#if preset.collaboration === COLLABORATION.accepted}
						<Button
							{...ICON_BUTTON}
							iconFa="fas fa-user-minus"
							title="Stop being listed as a co-author"
							disabled={busy}
							on:click={onLeaveAuthors} />
					{/if}
					{#if preset.canManage}
						<Button
							{...ICON_BUTTON}
							iconFa="fas fa-trash-alt"
							title="Delete"
							type="danger"
							disabled={busy}
							on:click={() => onConfirm('delete')} />
					{/if}
				</div>
			</div>
		</div>

		<div class="vote-container">
			{#key preset.id}
				<PresetVotes
					presetId={preset.id}
					upvotes={preset.upvotes ?? 0}
					downvotes={preset.downvotes ?? 0}
					myVote={preset.myVote ?? 0}
					blockedReason={voteBlocked} />
			{/key}
		</div>
	</div>
</div>

<style>
	.preset-header-box {
		padding: 0;
		border-radius: 12px;
		background-color: black;
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		z-index: 1;
	}

	.preset-header-box.leaderboard-header-box {
		margin: 0 !important;
	}

	.pr-header {
		position: relative;
		display: flex;
		align-items: flex-start;
		gap: 1em;
		padding: 0.6em;
		border-radius: 12px;
		color: var(--alternate);
	}

	.cinematics {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.cinematics-canvas {
		position: absolute;
		top: 0;
		left: 0;
		width: 110%;
		height: 110%;
		z-index: -1;
		filter: blur(5em) opacity(0.5) saturate(250%);
		transform: scale(1.1) translateZ(0);
	}

	.cinematics-canvas canvas {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		transition: opacity 0.3s;
	}

	.cinematics-canvas.placeholder {
		background: linear-gradient(135deg, #ff1f6b, #1f8bff);
	}

	.main-container {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		flex: 1;
		min-width: 0;
		padding: 0.2em 0.4em;
	}

	.header-top-part,
	.header-bottom-part {
		z-index: 1;
	}

	.header-bottom-part {
		padding-top: 0.6em;
	}

	.pr-title-line {
		margin: 0 0 0.2em -0.05em;
		color: inherit !important;
		text-transform: none;
		letter-spacing: normal;
		line-height: 1.2;
		word-break: break-word;
	}

	.pr-name {
		display: inline-block;
		color: color-mix(in srgb, var(--textColor, white) 80%, transparent) !important;
		font-weight: 600;
	}

	.name-long {
		font-size: 1.2em;
	}

	.name-short {
		font-size: 1.8em;
	}

	.title-container {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.35em;
	}

	.owner-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		padding: 0.3em 0.5em 0.3em 0.3em;
		border-radius: 0.6em;
		color: var(--textColor, white) !important;
		background-color: rgb(32 32 32 / calc(45% * var(--presets-shade, 1)));
	}

	.owner-pill:hover {
		background-color: rgb(71 71 71 / calc(63% * var(--presets-shade, 1)));
	}

	.authors {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35em;
	}

	.owner-pill.invited {
		opacity: 0.65;
		outline: 1px dashed color-mix(in srgb, var(--textColor, white) 35%, transparent);
		outline-offset: -1px;
	}

	.owner-pill.invited i {
		font-size: 0.75em;
		opacity: 0.8;
	}

	.owner-pill img {
		width: 1.45em;
		aspect-ratio: 1;
		border-radius: 100%;
	}

	.status-and-type {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25em;
	}

	.pr-status {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.3em 0.5em;
		border: 2px solid var(--status-color);
		border-radius: 10px;
		background: linear-gradient(
			rgb(26 26 26 / calc(65% * var(--presets-shade, 1))),
			rgb(16 16 16 / calc(79% * var(--presets-shade, 1)))
		);
		color: var(--textColor, aliceblue) !important;
		font-size: small;
		line-height: 1.5;
	}

	button.pr-status {
		font-family: inherit;
		cursor: pointer;
	}

	a.pr-status:hover,
	button.pr-status:hover {
		background: color-mix(in srgb, var(--status-color) 18%, rgb(16 16 16 / calc(79% * var(--presets-shade, 1))));
	}

	.pr-dates {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.9em;
		font-size: 0.85em;
		color: color-mix(in srgb, var(--textColor, white) 55%, transparent);
	}

	.icons-container {
		display: flex;
		flex-wrap: wrap;
		gap: 3px;
		width: fit-content;
		transform: scale(1.15);
		transform-origin: left bottom;
	}

	.icons-container :global(.button) {
		width: 22px !important;
		height: 22px !important;
		font-size: 12px !important;
		overflow: hidden !important;
		border-radius: 5px !important;
		display: flex !important;
		justify-content: center !important;
		align-items: center !important;
		text-align: center !important;
	}

	.vote-container {
		flex: none;
		align-self: center;
		padding: 0 0.6em;
		z-index: 1;
	}

	:global(html.preset-morph) .preset-header-box {
		view-transition-name: preset-shell;
	}

	:global(html.preset-morph) .pr-name {
		view-transition-name: preset-title;
	}

	:global(html.preset-morph) .authors {
		view-transition-name: preset-authors;
	}

	@media screen and (max-width: 767px) {
		.preset-header-box {
			border-radius: 0;
		}

		.pr-header {
			flex-direction: column;
			align-items: center;
			text-align: center;
		}

		.cinematics-canvas {
			width: 100%;
			transform: scaleY(1.2) translateZ(0);
		}

		.main-container {
			width: 100%;
		}

		.title-container {
			align-items: center;
		}

		.authors,
		.status-and-type,
		.pr-dates {
			justify-content: center;
		}

		.icons-container {
			margin: 0 auto;
			transform: none;
		}
	}
</style>
