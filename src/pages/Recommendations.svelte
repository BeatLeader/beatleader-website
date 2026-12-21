<script context="module">
	// The last run and its form, so that coming back from a leaderboard or a profile doesn't lose them
	let saved = null;
</script>

<script>
	import {onDestroy, onMount} from 'svelte';
	import {navigate} from 'svelte-routing';
	import {MetaTags} from 'svelte-meta-tags';
	import Button from '../components/Common/Button.svelte';
	import ContentBox from '../components/Common/ContentBox.svelte';
	import Difficulty from '../components/Song/Difficulty.svelte';
	import MapCell from '../components/Recommendations/MapCell.svelte';
	import PeersGraph from '../components/Recommendations/PeersGraph.svelte';
	import SearchPicker from '../components/Recommendations/SearchPicker.svelte';
	import SeedTable from '../components/Recommendations/SeedTable.svelte';
	import {BL_API_URL, CURRENT_URL} from '../network/queues/beatleader/api-queue';
	import ssrConfig from '../ssr-config';
	import createAccountStore from '../stores/beatleader/account';
	import {saveFromUrl} from '../stores/playlists';
	import {formatNumber} from '../utils/format';
	import {searchPlayers} from '../utils/reesabers';

	document.body.classList.remove('slim');

	const GRAPH_PEERS = 40;
	const SEARCH_RESULTS = 15;
	const RANKED = 3;
	const DESCRIPTION = 'Ranked maps to play next, from the top plays of players at your level';

	const account = createAccountStore();

	let player = saved?.player ?? null;
	let choosingPlayer = false;
	let targetLevel = saved?.targetLevel ?? null; // null: the player's own level
	let maxStars = saved?.maxStars ?? 15;
	let easierWeight = saved?.easierWeight ?? 100;
	let excludeAlreadyPlayed = saved?.excludeAlreadyPlayed ?? true;

	let run = saved?.run ?? null;
	let selected = saved?.selected ?? new Set();
	let added = saved?.added ?? []; // leaderboard ids
	let searchedMaps = saved?.searchedMaps ?? {};
	let customSeeds = saved?.customSeeds ?? false; // false: the server picks them
	let playsFilter = '';

	let loading = false;
	let error = saved?.error ?? null;
	let request = null;

	onMount(async () => {
		if (saved?.maxStars) return;
		try {
			const hardest = await fetch(`${BL_API_URL}leaderboards?type=ranked&sortBy=stars&order=desc&count=1`).then(r => r.json());
			const stars = hardest?.data?.[0]?.difficulty?.stars;
			if (stars) maxStars = Math.ceil(stars * 10) / 10;
		} catch (e) {}
	});

	onDestroy(() => {
		request?.abort();
		saved = {player, targetLevel, maxStars, easierWeight, excludeAlreadyPlayed, run, selected, added, searchedMaps, customSeeds, error};
	});

	async function findPlayers(text) {
		const term = text.match(/\/u\/([0-9a-zA-Z]+)/)?.[1] ?? text;
		const players = await searchPlayers(term, SEARCH_RESULTS);
		return [...players.filter(p => p.id === term), ...players.filter(p => p.id !== term)];
	}

	async function findMaps(text) {
		// .../leaderboard/global/2cf6391/1 -> 2cf6391
		const id = text.match(/leaderboard\/(?:[a-z]+\/)?([0-9a-zA-Z]+)/)?.[1];
		let leaderboards;
		if (id) {
			const response = await fetch(`${BL_API_URL}leaderboard/${id}?count=1`);
			const leaderboard = response.ok ? await response.json() : null;
			leaderboards = leaderboard?.difficulty?.status === RANKED ? [leaderboard] : [];
		} else {
			const query = `type=ranked&search=${encodeURIComponent(text)}&sortBy=playcount&order=desc&count=${SEARCH_RESULTS}`;
			const response = await fetch(`${BL_API_URL}leaderboards?${query}`);
			if (!response.ok) throw new Error(response.statusText);
			leaderboards = (await response.json()).data;
		}
		return leaderboards.map(({id, song, difficulty}) => ({
			id,
			leaderboardId: id,
			hash: song.hash,
			name: song.name,
			mapper: song.mapper,
			cover: song.coverImage,
			difficultyName: difficulty.difficultyName,
			modeName: difficulty.modeName,
			stars: difficulty.stars,
		}));
	}

	function choosePlayer(chosen) {
		choosingPlayer = false;
		if (chosen.id === player?.id) return;

		request?.abort();
		// The level, the seeds and the results were the previous player's
		if (player) targetLevel = null;
		player = {id: chosen.id, name: chosen.name, avatar: chosen.avatar};
		run = null;
		error = null;
		loading = false;
		selected = new Set();
		added = [];
		customSeeds = false;
	}

	async function recommend(automaticSeeds = false) {
		if (!player || loading) return;

		if (automaticSeeds) customSeeds = false;
		const ids = [...selected];
		const controller = (request = new AbortController());
		loading = true;
		error = null;
		try {
			const response = await fetch(`${BL_API_URL}recommendations`, {
				method: 'POST',
				headers: {'Content-Type': 'application/json'},
				signal: controller.signal,
				body: JSON.stringify({
					playerId: player.id,
					targetLevel,
					easierWeight,
					excludeAlreadyPlayed,
					seeds: customSeeds ? ids.filter(id => playsById[id]) : null,
					addedSeeds: customSeeds ? ids.filter(id => !playsById[id]) : [],
				}),
			});
			if (!response.ok) throw new Error(await errorText(response));

			const result = await response.json();
			if (request !== controller) return;
			run = result;
			error = result.error;
			added = result.addedSeeds;
			selected = new Set([...result.seeds, ...result.addedSeeds]);
		} catch (e) {
			if (e.name === 'AbortError' || request !== controller) return;
			error = e instanceof TypeError ? "Can't reach the server, try again later." : e.message;
		} finally {
			if (request === controller) loading = false;
		}
	}

	async function errorText(response) {
		if (response.status === 429) return 'Too many requests, try again in a few seconds.';
		const text = response.status < 500 ? await response.text() : '';
		return text && text.length < 200 ? text : 'Something went wrong, try again later.';
	}

	function toggle(id) {
		if (selected.has(id)) {
			selected.delete(id);
		} else {
			selected.add(id);
		}
		selected = selected;
		customSeeds = true;
	}

	function unselectAll() {
		selected = new Set();
		customSeeds = true;
	}

	function addMap(map) {
		searchedMaps = {...searchedMaps, [map.id]: map};
		if (!run.seeds.includes(map.id) && !added.includes(map.id)) added = [...added, map.id];
		selected = selected.add(map.id);
		customSeeds = true;
	}

	function removeMap(id) {
		added = added.filter(a => a !== id);
		selected.delete(id);
		selected = selected;
		customSeeds = true;
	}

	function download() {
		const songs = new Map();
		for (const {leaderboardId} of run.results) {
			const {hash, name, mapper, difficultyName, modeName} = mapsById[leaderboardId];
			if (!songs.has(hash)) songs.set(hash, {hash, songName: name, levelAuthorName: mapper ?? '', difficulties: []});
			songs.get(hash).difficulties.push({
				name: difficultyName.charAt(0).toLowerCase() + difficultyName.slice(1),
				characteristic: modeName,
			});
		}
		const playlist = {
			playlistTitle: `Recommendations for ${run.player.name}`,
			playlistAuthor: 'BeatLeader',
			songs: [...songs.values()],
		};
		const url = URL.createObjectURL(new Blob([JSON.stringify(playlist)], {type: 'application/json'}));
		saveFromUrl(url, 'recommendations.bplist');
		setTimeout(() => URL.revokeObjectURL(url), 10000);
	}

	const openPlayer = (e, id) => {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		navigate(`/u/${id}`);
	};

	const byId = list => Object.fromEntries((list ?? []).map(item => [item.leaderboardId, item]));
	const matches = (map, filter) => `${map.name} ${map.mapper} ${map.difficultyName}`.toLowerCase().includes(filter);

	$: me = $account?.player;
	$: if (!player && me?.playerId) player = {id: me.playerId, name: me.name, avatar: me.playerInfo?.avatar};

	$: playsById = byId(run?.plays);
	$: mapsById = {...searchedMaps, ...byId(run?.maps)};
	$: toRow = id => ({map: mapsById[id], play: playsById[id]});
	$: seedRows = (run?.seeds ?? []).filter(id => !added.includes(id)).map(toRow);
	$: addedRows = added.map(toRow);
	$: listed = new Set([...(run?.seeds ?? []), ...added]);
	$: otherRows = (run?.plays ?? [])
		.map(p => p.leaderboardId)
		.filter(id => !listed.has(id))
		.map(toRow);
	$: filter = playsFilter.trim().toLowerCase();
	$: filteredRows = filter ? otherRows.filter(row => matches(row.map, filter)) : otherRows;

	$: playerLevel = run?.playerLevel ?? null;
	$: sliderLevel = targetLevel ?? playerLevel ?? maxStars / 2;
	$: aimsElsewhere = playerLevel != null && run?.targetLevel != null && Math.abs(run.targetLevel - playerLevel) >= 0.005;
</script>

<section class="align-content">
	<article class="page-content">
		<ContentBox zIndex={3}>
			<h1>Song Recommendations</h1>
			<p class="muted">
				Maps to play next: the top plays of similar players, the ones whose pp is nearest yours on the maps you're best at. Easier maps come
				first. Move the level to aim easier or harder.
			</p>

			<form on:submit|preventDefault={() => recommend()}>
				<div class="field player">
					<span class="caption">Player</span>
					{#if player && !choosingPlayer}
						<div class="chosen">
							{#if player.avatar}<img class="avatar" src={player.avatar} alt="" />{/if}
							<a href="/u/{player.id}" on:click={e => openPlayer(e, player.id)}>{player.name}</a>
							<button type="button" class="link" on:click={() => (choosingPlayer = true)}>Change</button>
						</div>
					{:else}
						<SearchPicker
							id="recommendations-players"
							label="Player"
							placeholder="Name, id or profile link"
							noResults="No players found"
							search={findPlayers}
							on:pick={e => choosePlayer(e.detail)}
							on:close={() => (choosingPlayer = false)}
							let:item>
							<img class="avatar" src={item.avatar} alt="" loading="lazy" />
							<span class="name">{item.name}</span>
							<span class="muted small">#{item.rank} · {formatNumber(item.pp, 0)}pp</span>
						</SearchPicker>
					{/if}
				</div>

				<div class="field">
					<label for="recommendations-level" title="The level to aim at. Yours is the median stars of your 50 best plays">
						Level:
						{#if targetLevel != null}
							{formatNumber(targetLevel)}★
							<button type="button" class="link" on:click|preventDefault={() => (targetLevel = null)}>Reset</button>
						{:else}
							{playerLevel != null ? `${formatNumber(playerLevel)}★ (your level)` : 'your level'}
						{/if}
					</label>
					<input
						id="recommendations-level"
						type="range"
						min="0"
						max={maxStars}
						step="0.05"
						value={sliderLevel}
						on:input={e => (targetLevel = Number(e.target.value))} />
				</div>

				<div class="field">
					<label
						for="recommendations-easier"
						title="How much maps under the level are favored: at 0 most suggestions are at the level or a little above, at 100 most are under it">
						Easier maps: {easierWeight}
					</label>
					<input id="recommendations-easier" type="range" min="0" max="100" step="5" bind:value={easierWeight} />
				</div>

				<label class="checkbox">
					<input type="checkbox" bind:checked={excludeAlreadyPlayed} />
					Exclude already played
				</label>

				<div class="buttons">
					<Button
						type="primary"
						iconFa="fas fa-wand-magic-sparkles"
						label="Recommend"
						{loading}
						disabled={!player || loading}
						noMargin={true}
						on:click={() => recommend()} />
				</div>
			</form>

			{#if error}<div class="error" role="alert">{error}</div>{/if}
		</ContentBox>

		{#if run}
			{#if run.results.length}
				<ContentBox>
					<div class="header">
						<h2>Suggestions</h2>
						<Button iconFa="fas fa-download" label="Download playlist" noMargin={true} on:click={download} />
					</div>
					<p class="muted">
						{#if playerLevel != null}
							<span title="The median stars of {run.player.name}'s {run.levelPlays} best plays">
								{run.player.name}'s level: <strong>{formatNumber(playerLevel)}★</strong>.
							</span>
						{/if}
						{#if aimsElsewhere}Aiming at <strong>{formatNumber(run.targetLevel)}★</strong>.{/if}
						{#if run.starWindow}
							Maps from {formatNumber(Math.max(0, run.targetLevel - run.starWindow))}★ to {formatNumber(run.targetLevel + run.starWindow)}★.
						{:else}
							No similar player has maps near this level, so these are the closest to it they play.
						{/if}
						{#if run.levelPlays < run.fewPlays}
							With only {run.levelPlays} ranked play{run.levelPlays === 1 ? '' : 's'}, the level and the suggestions are rough.
						{/if}
					</p>

					<table class="suggestions">
						<thead>
							<tr>
								<th class="position">#</th>
								<th>Map</th>
								<th class="numeric" title="Stars minus the level aimed at: negative is easier">vs level</th>
								<th class="numeric optional" title="How many of the similar players have it among their top plays">Players</th>
								<th class="numeric" title="The pp they got on it, on average: about what a score like theirs would give">Their pp</th>
							</tr>
						</thead>
						<tbody>
							{#each run.results as result, i (result.leaderboardId)}
								<tr>
									<td class="position">{i + 1}</td>
									<td><MapCell map={mapsById[result.leaderboardId]} stars={result.stars} modifier={result.modifier} /></td>
									<td class="numeric">{formatNumber(result.starsAboveLevel, 2, true)}</td>
									<td class="numeric optional">{result.peers}</td>
									<td class="numeric">{formatNumber(result.averagePp, 0)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</ContentBox>
			{/if}

			{#if run.peers.length}
				<ContentBox>
					<h2>Similar players</h2>
					<p class="muted">
						Each seed (the maps below) finds the players whose pp on it is nearest. The more seeds a player was found on, the closer they
						are to the middle. A filled dot brought at least one suggestion, the bigger the more.
						{#if run.peers.length > GRAPH_PEERS}These are the {GRAPH_PEERS} closest of {run.peers.length}.{/if}
					</p>
					<PeersGraph playerName={run.player.name} peers={run.peers.slice(0, GRAPH_PEERS)} {mapsById} />

					<details>
						<summary>All similar players ({run.peers.length})</summary>
						<table>
							<thead>
								<tr>
									<th>Player</th>
									<th class="numeric">Seeds</th>
									<th class="numeric" title="How many suggestions are among their top plays">Suggested</th>
									<th class="numeric">pp</th>
								</tr>
							</thead>
							<tbody>
								{#each run.peers as peer (peer.id)}
									<tr>
										<td class="ellipsis"><a href="/u/{peer.id}" on:click={e => openPlayer(e, peer.id)}>{peer.name}</a></td>
										<td class="numeric">{peer.seeds.length}</td>
										<td class="numeric">{peer.suggestions}</td>
										<td class="numeric">{formatNumber(peer.pp, 0)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</details>
				</ContentBox>
			{/if}

			{#if run.plays.length}
				<ContentBox>
					<h2>Seeds</h2>
					<p class="muted">
						Similar players are found on these maps. Unselect the ones to leave out, select more of the plays below or add any ranked map,
						then recommend again.
					</p>
					<div class="buttons">
						<Button iconFa="fas fa-xmark" label="Unselect all" noMargin={true} disabled={!selected.size} on:click={unselectAll} />
						{#if customSeeds}
							<Button
								iconFa="fas fa-rotate-left"
								label="Back to automatic seeds"
								noMargin={true}
								disabled={loading}
								on:click={() => recommend(true)} />
						{/if}
					</div>

					<SeedTable rows={seedRows} {selected} on:toggle={e => toggle(e.detail)} />

					<div class="add">
						<span class="caption">Add a map</span>
						<SearchPicker
							id="recommendations-maps"
							label="Add a map"
							placeholder="Song, mapper or leaderboard link"
							noResults="No ranked maps found"
							search={findMaps}
							on:pick={e => addMap(e.detail)}
							let:item>
							<img class="cover" src={item.cover} alt="" loading="lazy" />
							<span class="name">{item.name}<span class="muted small mapper">{item.mapper}</span></span>
							<Difficulty diff={{diff: item.difficultyName, type: item.modeName}} stars={item.stars} starsSuffix="★" nameAndStars={true} />
						</SearchPicker>
					</div>
					{#if addedRows.length}
						<h3>Added maps</h3>
						<SeedTable
							rows={addedRows}
							{selected}
							removable={true}
							on:toggle={e => toggle(e.detail)}
							on:remove={e => removeMap(e.detail)} />
					{/if}

					{#if otherRows.length}
						<details>
							<summary>Other plays ({otherRows.length})</summary>
							<input class="filter" type="text" placeholder="Filter by song, mapper or difficulty" bind:value={playsFilter} />
							<SeedTable rows={filteredRows} {selected} on:toggle={e => toggle(e.detail)} />
						</details>
					{/if}

					<div class="buttons">
						<Button
							type="primary"
							iconFa="fas fa-wand-magic-sparkles"
							label="Recommend with these seeds"
							{loading}
							disabled={loading}
							noMargin={true}
							on:click={() => recommend()} />
					</div>
				</ContentBox>
			{/if}
		{/if}
	</article>
</section>

<MetaTags
	title={ssrConfig.name + ' - Song Recommendations'}
	description={DESCRIPTION}
	openGraph={{
		title: ssrConfig.name + ' - Song Recommendations',
		description: DESCRIPTION,
		images: [{url: CURRENT_URL + '/assets/logo-small.png'}],
		siteName: ssrConfig.name,
	}}
	twitter={{
		handle: '@handle',
		site: '@beatleader_',
		cardType: 'summary',
		title: ssrConfig.name + ' - Song Recommendations',
		description: DESCRIPTION,
		image: CURRENT_URL + '/assets/logo-small.png',
		imageAlt: ssrConfig.name + "'s logo",
	}} />

<style>
	.align-content {
		display: flex;
		justify-content: center !important;
	}

	.page-content {
		width: 100%;
		max-width: 65em;
	}

	h1 {
		font-size: 1.6em;
		font-weight: 600;
	}

	h2 {
		font-size: 1.3em;
		font-weight: 600;
	}

	h3 {
		margin-top: 0.8em;
		font-weight: 600;
	}

	p {
		margin: 0.4em 0 0.9em;
	}

	.muted {
		color: color-mix(in srgb, var(--textColor, white) 70%, transparent);
	}

	.small {
		font-size: 0.85em;
	}

	.mapper {
		margin-left: 0.5em;
	}

	form {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 1em 1.5em;
	}

	.field {
		display: flex;
		flex: 1 1 13em;
		flex-direction: column;
		gap: 0.4em;
		min-width: 0;
	}

	.field.player {
		flex: 1.5 1 16em;
	}

	.field input[type='range'] {
		width: 100%;
		height: 2.2em;
		margin: 0;
		accent-color: var(--beatleader-primary);
		cursor: pointer;
	}

	.caption,
	label {
		font-weight: 600;
	}

	.chosen {
		display: flex;
		align-items: center;
		gap: 0.6em;
		min-height: 2.4em;
	}

	.chosen a {
		overflow: hidden;
		font-weight: 600;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: inherit;
	}

	.avatar,
	.cover {
		flex: none;
		width: 1.9em;
		height: 1.9em;
		object-fit: cover;
	}

	.avatar {
		border-radius: 50%;
	}

	.cover {
		border-radius: 4px;
	}

	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-weight: 600;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.link {
		padding: 0 0.2em;
		border: none;
		background: none;
		color: var(--beatleader-primary);
		font: inherit;
		font-size: 0.9em;
		cursor: pointer;
	}

	.link:hover {
		text-decoration: underline;
	}

	.checkbox {
		display: flex;
		align-items: center;
		gap: 0.5em;
		min-height: 2.4em;
		cursor: pointer;
	}

	.checkbox input {
		margin: 0;
		accent-color: var(--beatleader-primary);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6em;
	}

	details + .buttons,
	.add + .buttons {
		margin-top: 1em;
	}

	.header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
	}

	.error {
		margin-top: 1em;
		padding: 0.6em 0.8em;
		border-radius: 8px;
		background: rgb(200 40 40 / 25%);
	}

	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}

	th {
		text-align: left;
		font-size: 0.85em;
		opacity: 0.7;
	}

	th,
	td {
		padding: 0.35em 0.4em;
		border-bottom: 1px solid color-mix(in srgb, var(--textColor, white) 10%, transparent);
		vertical-align: middle;
	}

	.position {
		width: 2.4em;
	}

	.numeric {
		width: 5.5em;
		text-align: right;
		white-space: nowrap;
	}

	.ellipsis {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.add {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		max-width: 32em;
		margin-top: 1em;
	}

	details {
		margin-top: 1em;
	}

	summary {
		font-weight: 600;
		cursor: pointer;
	}

	.filter {
		width: 100%;
		margin: 0.6em 0;
		padding: 0.5em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / 30%);
		color: inherit;
		font: inherit;
	}

	@media screen and (max-width: 767px) {
		.optional {
			display: none;
		}

		.numeric {
			width: 4.4em;
		}
	}
</style>
