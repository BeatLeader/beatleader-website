<script>
	import {onMount} from 'svelte';
	import {errorText, useNotify} from '../../utils/notify';
	import DialogContent from '../Common/DialogContent.svelte';
	import Spinner from '../Common/Spinner.svelte';
	import PlayerNameWithFlag from '../Common/PlayerNameWithFlag.svelte';
	import {BL_API_URL} from '../../network/queues/beatleader/api-queue';
	import {debounce} from '../../utils/debounce';
	import {reeApi, presetPageUrl, setPresetKey, presetVisibilities, PRESET_VISIBILITY} from '../../utils/reesabers';

	export let preset;
	export let close;
	export let onChange = () => {};

	const notify = useNotify();

	const MODES = [...presetVisibilities].reverse().map(mode => ({
		...mode,
		cls: ['public', 'link', 'private'][mode.value],
		text: mode.value === PRESET_VISIBILITY.private ? 'Only you and the players below can open it.' : mode.text,
	}));

	let shares = null;
	let query = '';
	let results = [];
	let searching = false;
	let newPlayerCanEdit = false;
	let changingMode = false;

	$: mode = preset.visibility;
	$: pageLink = presetPageUrl(preset.id, mode === PRESET_VISIBILITY.link ? preset.linkKey : null);

	const fail = (e, fallback) => notify(errorText(e, fallback));
	const shareUrl = playerId => `reepreset/${preset.id}/shares/${encodeURIComponent(playerId)}`;

	function updated(newPreset) {
		preset = newPreset;
		setPresetKey(preset.id, preset.linkKey ?? null);
		onChange(preset);
	}

	async function loadShares() {
		try {
			shares = await reeApi('GET', `reepreset/${preset.id}/shares`);
		} catch (e) {
			shares = [];
			fail(e, 'Failed to load who has access');
		}
		if (shares.length !== (preset.sharesCount ?? 0)) updated({...preset, sharesCount: shares.length});
	}

	async function setMode(target) {
		if (changingMode || target === mode) return;
		changingMode = true;
		try {
			updated(await reeApi('PUT', `reepreset/${preset.id}`, {visibility: target}));
		} catch (e) {
			fail(e, 'Failed to change who can open it');
		}
		changingMode = false;
	}

	async function replaceLink() {
		try {
			updated(await reeApi('PUT', `reepreset/${preset.id}`, {newLink: true}));
			notify('New link created, the old one stopped working', 'success');
		} catch (e) {
			fail(e, 'Failed to replace the link');
		}
	}

	async function copy(text) {
		try {
			await navigator.clipboard.writeText(text);
			notify('Copied!', 'success');
		} catch {
			notify('Copy failed');
		}
	}

	const search = debounce(async value => {
		const term = value.trim();
		if (term.length < 2) {
			results = [];
			searching = false;
			return;
		}
		let found = [];
		try {
			const response = await fetch(`${BL_API_URL}players?search=${encodeURIComponent(term)}&count=6`).then(r => r.json());
			const taken = new Set([preset.owner?.id, ...(shares ?? []).map(s => s.player.id)]);
			found = (response?.data ?? []).filter(p => !taken.has(p.id));
		} catch {}
		if (query.trim() !== term) return;
		results = found;
		searching = false;
	}, 300);

	function onQueryInput() {
		searching = true;
		search(query);
	}

	async function addPlayer(player) {
		try {
			await reeApi('PUT', `${shareUrl(player.id)}?canEdit=${newPlayerCanEdit}`);
			results = results.filter(p => p.id !== player.id);
			await loadShares();
			notify(`Shared with ${player.name}`, 'success');
		} catch (e) {
			fail(e, 'Failed to share');
		}
	}

	async function setCanEdit(share, canEdit) {
		try {
			await reeApi('PUT', `${shareUrl(share.player.id)}?canEdit=${canEdit}`);
			share.canEdit = canEdit;
			shares = shares;
		} catch (e) {
			fail(e, 'Failed to change access');
			await loadShares();
		}
	}

	async function removePlayer(share) {
		try {
			await reeApi('DELETE', shareUrl(share.player.id));
			shares = shares.filter(s => s !== share);
			updated({...preset, sharesCount: shares.length});
		} catch (e) {
			fail(e, 'Failed to remove access');
		}
	}

	onMount(loadShares);
</script>

<div class="dialog-container">
	<DialogContent type="alert" title={`Share "${preset.name}"`} okButton="Done" okButtonType="primary" on:confirm={close}>
		<div slot="content" class="share-content">
			<section>
				<div class="section-label">Who can open it</div>
				<div class="modes" role="radiogroup">
					{#each MODES as option (option.value)}
						<button
							class="visibility mode-{option.cls}"
							class:on={mode === option.value}
							role="radio"
							aria-checked={mode === option.value}
							disabled={changingMode}
							on:click={() => setMode(option.value)}>
							<span class="visibility-icon"><i class={option.icon}></i></span>
							<span class="visibility-text">
								<b>{option.label}</b>
								<small>{option.text}</small>
							</span>
							<span class="check" aria-hidden="true"><i class="fas fa-check"></i></span>
						</button>
					{/each}
				</div>
			</section>

			<section>
				<div class="section-label">Link</div>
				<div class="link-row">
					<input class="field" readonly value={pageLink} on:focus={e => e.target.select()} />
					<button class="small-btn" title="Copy the link" aria-label="Copy the link" on:click={() => copy(pageLink)}
						><i class="fas fa-copy"></i></button>
					{#if mode === PRESET_VISIBILITY.link}
						<button
							class="small-btn warn"
							title="Replace the link: the old one stops working"
							aria-label="Replace the link: the old one stops working"
							on:click={replaceLink}><i class="fas fa-rotate"></i></button>
					{/if}
				</div>
				{#if mode === PRESET_VISIBILITY.private}
					<small class="hint"
						>Opens for you and the players below. Pick "Anyone with the link" to share it without adding players.</small>
				{:else if mode === PRESET_VISIBILITY.link}
					<small class="hint">Anyone you send this link to can open the page, preview it in 3D and download it.</small>
				{/if}
			</section>

			<section>
				<div class="section-label">
					Players with access {#if shares?.length}<span class="count">{shares.length}</span>{/if}
				</div>
				{#if shares === null}
					<Spinner />
				{:else if !shares.length}
					<small class="hint">Nobody yet. Players you add find it under "Shared with me" on the presets page.</small>
				{:else}
					{#each shares as share (share.player.id)}
						<div class="player-row">
							{#if share.player.avatar}<img class="avatar" src={share.player.avatar} alt="" loading="lazy" />{/if}
							<span class="player-name"><PlayerNameWithFlag player={share.player} /></span>
							<button
								class="role-chip"
								class:edit={share.canEdit}
								title="Editors can change the name, description, tags, files and gallery. Click to switch."
								on:click={() => setCanEdit(share, !share.canEdit)}>
								<i class={share.canEdit ? 'fas fa-user-pen' : 'fas fa-eye'}></i>
								{share.canEdit ? 'Can edit' : 'Can view'}
							</button>
							<button
								class="small-btn danger"
								title="Remove access"
								aria-label="Remove access"
								on:click={() => removePlayer(share)}><i class="fas fa-xmark"></i></button>
						</div>
					{/each}
				{/if}
			</section>

			<section>
				<div class="section-label">Add player</div>
				<div class="add-row">
					<label class="search-field">
						<i class="fas fa-search"></i>
						<input type="text" placeholder="Player name or profile ID" bind:value={query} on:input={onQueryInput} />
					</label>
					<button
						class="role-chip"
						class:edit={newPlayerCanEdit}
						title="Access new players get, click to switch"
						on:click={() => (newPlayerCanEdit = !newPlayerCanEdit)}>
						<i class={newPlayerCanEdit ? 'fas fa-user-pen' : 'fas fa-eye'}></i>
						{newPlayerCanEdit ? 'Can edit' : 'Can view'}
					</button>
				</div>
				{#if searching}
					<Spinner />
				{:else}
					{#each results as player (player.id)}
						<button class="player-row result" title="Share with {player.name}" on:click={() => addPlayer(player)}>
							<img class="avatar" src={player.avatar} alt="" loading="lazy" />
							<span class="player-name">{player.name}</span>
							<i class="fas fa-plus"></i>
						</button>
					{/each}
				{/if}
			</section>
		</div>
	</DialogContent>
</div>

<style>
	.dialog-container {
		margin: 1em;
		width: min(34em, 85vw);
	}

	.share-content {
		display: flex;
		flex-direction: column;
		gap: 1.1em;
		max-height: min(36em, calc(100vh - 4rem - 11em));
		overflow-y: auto;
	}

	button i {
		line-height: 1.3em;
		text-align: center;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 0.45em;
	}

	.section-label {
		display: flex;
		align-items: center;
		gap: 0.4em;
		font-size: 0.75em;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		opacity: 0.6;
	}

	.count {
		padding: 0 0.45em;
		border-radius: 1em;
		background-color: var(--dimmed);
	}

	.modes {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
	}

	.visibility {
		--mode-color: 150, 150, 150;
		display: flex;
		align-items: center;
		gap: 0.8em;
		width: 100%;
		padding: 0.55em 0.9em;
		border-radius: 0.6em;
		border: 1px solid var(--dimmed);
		background-color: color-mix(in srgb, var(--textColor, white) 3%, transparent);
		color: inherit;
		font-family: inherit;
		font-size: inherit;
		text-align: left;
		cursor: pointer;
	}

	.visibility:hover:not(.on) {
		background-color: color-mix(in srgb, var(--textColor, white) 7%, transparent);
	}

	.visibility:disabled {
		cursor: progress;
	}

	.mode-link {
		--mode-color: 63, 167, 255;
	}

	.mode-public {
		--mode-color: 66, 177, 41;
	}

	.visibility.on {
		border-color: rgba(var(--mode-color), 0.6);
		background-color: rgba(var(--mode-color), 0.08);
	}

	.check {
		visibility: hidden;
		color: rgb(var(--mode-color));
	}

	.visibility.on .check {
		visibility: visible;
	}

	.visibility-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.2em;
		height: 2.2em;
		border-radius: 50%;
		background-color: var(--dimmed);
	}

	.visibility.on .visibility-icon {
		background-color: rgba(var(--mode-color), 0.5);
	}

	.visibility-text {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.visibility-text small,
	.hint {
		font-size: 0.8em;
		opacity: 0.65;
	}

	.link-row,
	.add-row,
	.player-row {
		display: flex;
		align-items: center;
		gap: 0.5em;
	}

	.field,
	.search-field {
		flex: 1;
		min-width: 0;
		height: 2.1em;
		padding: 0 0.6em;
		border-radius: 0.45em;
		border: 1px solid var(--dimmed);
		background-color: rgb(0 0 0 / calc(25% * var(--presets-shade, 1)));
		color: inherit;
		font-size: 0.9em;
	}

	.search-field {
		display: flex;
		align-items: center;
		gap: 0.5em;
	}

	.search-field i {
		opacity: 0.5;
	}

	.search-field input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: transparent;
		color: inherit;
	}

	.small-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 2.1em;
		height: 2.1em;
		border: none;
		border-radius: 0.45em;
		background-color: color-mix(in srgb, var(--textColor, white) 8%, transparent);
		color: inherit;
		cursor: pointer;
	}

	.small-btn:hover {
		background-color: color-mix(in srgb, var(--textColor, white) 16%, transparent);
	}

	.small-btn.warn:hover {
		background-color: rgba(255, 170, 0, 0.45);
	}

	.small-btn.danger:hover {
		background-color: rgba(233, 78, 54, 0.55);
	}

	.avatar {
		width: 1.8em;
		height: 1.8em;
		border-radius: 50%;
		flex: none;
	}

	.player-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.role-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		flex: none;
		height: 1.9em;
		padding: 0 0.7em;
		border-radius: 1em;
		border: 1px solid var(--dimmed);
		background: transparent;
		color: inherit;
		font-size: 0.8em;
		cursor: pointer;
	}

	.role-chip.edit {
		border-color: rgba(63, 167, 255, 0.6);
		background-color: rgba(63, 167, 255, 0.15);
	}

	.result {
		width: 100%;
		padding: 0.3em 0.5em;
		border: none;
		border-radius: 0.45em;
		background: transparent;
		color: inherit;
		text-align: left;
		cursor: pointer;
	}

	.result:hover {
		background-color: color-mix(in srgb, var(--textColor, white) 7%, transparent);
	}

	:global(.wrap .window) {
		width: auto !important;
		height: auto !important;
	}
</style>
