<script>
	import {createEventDispatcher, onMount} from 'svelte';
	import {navigate} from 'svelte-routing';
	import Dialog from '../Common/Dialog.svelte';
	import Spinner from '../Common/Spinner.svelte';
	import {reeApi} from '../../utils/reesabers';
	import {DifficultyStatus, formatDiffStatus, getDiffNameColor} from '../../utils/beatleader/format';
	import {dateFromUnix, formatDate} from '../../utils/date';
	import {formatNumber} from '../../utils/format';
	import {errorText} from '../../utils/notify';

	const dispatch = createEventDispatcher();

	export let leaderboardId;

	let targets = null;
	let error = null;
	let versionId = null;
	let targetId = null;
	let busy = false;
	let result = null;

	function portal(node) {
		document.body.appendChild(node);
		return {destroy: () => node.remove()};
	}

	const diffName = name => (name ?? '').replace('Plus', '+');
	const diffColor = name => getDiffNameColor(name ?? '') ?? 'var(--dimmed)';
	const shortHash = hash => (hash ?? '').slice(0, 7).toLowerCase();
	const uploaded = time => (time ? formatDate(dateFromUnix(time), 'medium', null) : 'unknown date');
	const plural = (count, word) => `${formatNumber(count, 0)} ${word}${count === 1 ? '' : 's'}`;

	function pickVersion(item) {
		const {value, mode} = targets.leaderboard;
		versionId = item.songId;
		targetId = item.difficulties.find(d => d.value === value && d.mode === mode)?.leaderboardId ?? null;
	}

	function groupByMode(difficulties) {
		const groups = [];
		for (const d of difficulties) {
			let group = groups.find(g => g.mode === d.modeName);
			if (!group) groups.push((group = {mode: d.modeName, difficulties: []}));
			group.difficulties.push(d);
		}
		return groups;
	}

	async function load() {
		try {
			targets = await reeApi('GET', `leaderboard/${leaderboardId}/scores/migrate/targets`);
			if (targets?.versions?.length) pickVersion(targets.versions[0]);
		} catch (e) {
			error = errorText(e, "Couldn't load the versions of this map");
		}
	}

	async function migrate() {
		if (!target || busy) return;

		busy = true;
		error = null;
		try {
			result = await reeApi('POST', `leaderboard/${leaderboardId}/scores/migrate?to=${encodeURIComponent(target.leaderboardId)}`);
		} catch (e) {
			error = errorText(e, "Couldn't move the scores");
		} finally {
			busy = false;
		}
	}

	function done() {
		dispatch('migrated');
		dispatch('finished');
	}

	function openTarget() {
		dispatch('finished');
		navigate(targetUrl);
	}

	onMount(load);

	$: source = targets?.leaderboard ?? null;
	$: current = targets?.version ?? null;
	$: version = targets?.versions?.find(v => v.songId === versionId) ?? null;
	$: target = version?.difficulties?.find(d => d.leaderboardId === targetId) ?? null;
	$: targetUrl = target ? `/leaderboard/global/${target.leaderboardId}/1` : null;
	$: modes = groupByMode(version?.difficulties ?? []);
	$: anyRanked = source?.status === DifficultyStatus.ranked || target?.status === DifficultyStatus.ranked;
	$: versionNumbers = Object.fromEntries(
		(targets ? [targets.version, ...targets.versions] : []).sort((a, b) => a.uploadTime - b.uploadTime).map((v, i) => [v.songId, i + 1])
	);
	$: newestId =
		targets?.versions?.length && targets.versions[0].uploadTime > (current?.uploadTime ?? 0) ? targets.versions[0].songId : null;
</script>

<div use:portal>
	{#if result}
		<Dialog type="alert" title="Scores moved" okButton="Done" on:confirm={done}>
			<div slot="content" class="migrate-form">
				<p>
					Moved <b>{plural(result.moved, 'score')}</b> of {plural(result.players, 'player')} to {diffName(target?.difficultyName)}
					{target?.modeName} of version {versionNumbers[versionId]}.
				</p>
				{#if result.kept}
					<p>{plural(result.kept, 'player')} already had a score there, theirs stayed on this leaderboard.</p>
				{/if}
				{#if result.attempts}
					<p>{plural(result.attempts, 'attempt')} moved with them.</p>
				{/if}
				<p class="hint">
					Both leaderboards are refreshed.{#if anyRanked}&nbsp;Player pp and clan rankings update in a few minutes.{/if}
				</p>
				{#if target}
					<a href={targetUrl} on:click|preventDefault={openTarget}>Open the new leaderboard</a>
				{/if}
			</div>
		</Dialog>
	{:else}
		<Dialog
			type="confirm"
			title="Move scores to another version"
			okButton={busy ? 'Moving...' : 'Move scores'}
			okButtonDisabled={!target || busy}
			on:confirm={migrate}
			on:cancel={() => !busy && dispatch('finished')}>
			<div slot="content" class="migrate-form">
				{#if !targets && !error}
					<div class="loading"><Spinner /></div>
				{:else if targets}
					<div class="migrate-field">
						<span class="migrate-label">From</span>
						<div class="version static">
							<img src={current.coverImage} alt="" />
							<div class="version-info">
								<span class="version-title">
									Version {versionNumbers[current.songId]}
									<span class="diff-name" style="--diff-color: {diffColor(source.difficultyName)}"
										>{diffName(source.difficultyName)} {source.modeName}</span>
								</span>
								<span class="version-meta"
									>{current.songId} · {shortHash(current.hash)} · uploaded {uploaded(current.uploadTime)} · {plural(
										source.plays,
										'score'
									)}</span>
							</div>
						</div>
					</div>

					{#if targets.versions.length}
						<div class="migrate-field">
							<span class="migrate-label">To version</span>
							<div class="versions">
								{#each targets.versions as item (item.songId)}
									<button class="version" class:active={item.songId === versionId} on:click={() => pickVersion(item)}>
										<img src={item.coverImage} alt="" loading="lazy" />
										<div class="version-info">
											<span class="version-title">
												Version {versionNumbers[item.songId]}
												{#if item.songId === newestId}<span class="newest-tag">Newest</span>{/if}
											</span>
											<span class="version-meta"
												>{item.songId} · {shortHash(item.hash)} · uploaded {uploaded(
													item.uploadTime
												)}{#if item.name !== current.name}&nbsp;·
													{item.name}{/if}</span>
										</div>
									</button>
								{/each}
							</div>
						</div>

						{#if version}
							<div class="migrate-field">
								<span class="migrate-label">Difficulty</span>
								{#if modes.length}
									{#each modes as group (group.mode)}
										<div class="mode-row">
											<span class="mode-name">{group.mode}</span>
											<div class="chips">
												{#each group.difficulties as d (d.leaderboardId)}
													<button
														class="diff-chip"
														class:active={d.leaderboardId === targetId}
														style="--diff-color: {diffColor(d.difficultyName)}"
														title="{plural(d.plays, 'score')}, {d.notes} notes"
														on:click={() => (targetId = d.leaderboardId)}>
														{diffName(d.difficultyName)}
														{#if d.status !== DifficultyStatus.unranked}
															<span class="status">{formatDiffStatus(d.status)}</span>
														{/if}
													</button>
												{/each}
											</div>
										</div>
									{/each}
								{:else}
									<p class="hint">This version has no leaderboards.</p>
								{/if}
							</div>
						{/if}

						{#if target}
							<div class="summary">
								<p>
									{plural(target.plays, 'score')} there already. Players with a score on both leaderboards keep both where
									they are, the other scores move with their attempts.
								</p>
								{#if source.notes !== target.notes}
									<p class="warning">
										<i class="fas fa-triangle-exclamation"></i>
										{formatNumber(source.notes, 0)} notes here, {formatNumber(target.notes, 0)} there. Scores keep their
										base score, accuracy and pp are recalculated for the new map.
									</p>
								{/if}
								{#if target.status !== source.status}
									<p class="warning">
										<i class="fas fa-triangle-exclamation"></i>
										{formatDiffStatus(source.status)} here, {formatDiffStatus(target.status).toLowerCase()} there.
									</p>
								{/if}
							</div>
						{/if}
					{:else}
						<p class="hint">This map has no other versions on BeatLeader.</p>
					{/if}
				{/if}

				{#if error}
					<p class="error">{error}</p>
				{/if}
			</div>
		</Dialog>
	{/if}
</div>

<style>
	.migrate-form {
		display: flex;
		flex-direction: column;
		gap: 0.9em;
		width: min(34em, 82vw);
	}

	.migrate-form p {
		margin: 0;
	}

	.loading {
		display: flex;
		justify-content: center;
		padding: 1em;
	}

	.migrate-field {
		display: flex;
		flex-direction: column;
		gap: 0.35em;
	}

	.migrate-label {
		color: var(--textColor, white);
		font-weight: 600;
	}

	.versions {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
		max-height: 15em;
		overflow-y: auto;
	}

	.version {
		display: flex;
		align-items: center;
		gap: 0.7em;
		padding: 0.4em 0.6em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: color-mix(in srgb, var(--textColor, white) 5%, transparent);
		color: inherit;
		font: inherit;
		text-align: left;
	}

	button.version {
		cursor: pointer;
	}

	button.version:hover {
		border-color: color-mix(in srgb, var(--textColor, white) 35%, transparent);
	}

	.version.active {
		border-color: var(--beatleader-primary);
		background: color-mix(in srgb, var(--beatleader-primary) 25%, transparent);
	}

	.version img {
		width: 2.4em;
		height: 2.4em;
		border-radius: 5px;
		object-fit: cover;
		flex: none;
	}

	.version-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.version-title {
		display: flex;
		align-items: center;
		gap: 0.5em;
		font-weight: 600;
	}

	.version-meta {
		font-size: 0.8em;
		opacity: 0.7;
		overflow-wrap: anywhere;
	}

	.newest-tag {
		padding: 0.05em 0.5em;
		border-radius: 999px;
		background: var(--beatleader-primary);
		color: white;
		font-size: 0.7em;
		font-weight: 600;
	}

	.diff-name {
		color: var(--diff-color);
		font-weight: 500;
		filter: brightness(1.3);
	}

	.mode-row {
		display: flex;
		align-items: center;
		gap: 0.6em;
	}

	.mode-name {
		width: 6.5em;
		flex: none;
		font-size: 0.85em;
		opacity: 0.75;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3em;
	}

	.diff-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.25em 0.75em;
		border: 1px solid color-mix(in srgb, var(--diff-color) 60%, transparent);
		border-radius: 999px;
		background: color-mix(in srgb, var(--diff-color) 12%, transparent);
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	.diff-chip:hover {
		background: color-mix(in srgb, var(--diff-color) 25%, transparent);
	}

	.diff-chip.active {
		border-color: var(--diff-color);
		background: color-mix(in srgb, var(--diff-color) 55%, transparent);
	}

	.status {
		font-size: 0.75em;
		opacity: 0.85;
	}

	.summary {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		font-size: 0.9em;
	}

	.hint {
		font-size: 0.9em;
		opacity: 0.75;
	}

	.warning {
		color: #ffcc66;
	}

	.error {
		color: #ff6b6b;
	}

	a {
		color: var(--beatleader-primary);
	}
</style>
