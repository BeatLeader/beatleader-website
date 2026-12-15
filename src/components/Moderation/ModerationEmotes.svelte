<script>
	import {onDestroy} from 'svelte';
	import {errorText, useNotify} from '../../utils/notify';
	import {EMOTE_NAME} from '../../utils/markdown';
	import {IMAGE_TYPES} from '../../utils/reesaber-inspect';
	import {customEmotes, filterEmotes, loadCustomEmotes, reeApi, reeUpload} from '../../utils/reesabers';
	import Spinner from '../Common/Spinner.svelte';

	const NAME = new RegExp(`^${EMOTE_NAME}$`);
	const MAX_SIZE = 512 * 1024;

	const notify = useNotify();

	let loaded = false;
	let error = null;
	let busy = false;
	let importing = false;
	let importResult = null;
	let query = '';
	let newName = '';
	let newFile = null;
	let fileInput;
	let renaming = null;
	let renameValue = '';
	let confirming = null;
	let preview = null;

	$: shown = filterEmotes($customEmotes, query);
	$: newNameValid = NAME.test(cleanName(newName));
	$: setPreview(newFile);

	const cleanName = name => name.trim().replace(/^:|:$/g, '');

	function setPreview(file) {
		if (preview) URL.revokeObjectURL(preview);
		preview = file ? URL.createObjectURL(file) : null;
	}

	onDestroy(() => setPreview(null));

	async function load() {
		try {
			await loadCustomEmotes(true);
			error = null;
		} catch (e) {
			error = errorText(e);
		} finally {
			loaded = true;
		}
	}

	async function act(task, failure) {
		busy = true;
		try {
			await task();
			await load();
		} catch (e) {
			notify(errorText(e, failure));
		} finally {
			busy = false;
		}
	}

	const nameFromFile = file =>
		file.name
			.replace(/\.[^.]+$/, '')
			.replace(/[^A-Za-z0-9_]+/g, '_')
			.replace(/^_+|_+$/g, '')
			.slice(0, 32);

	function onFile(e) {
		const file = e.target.files?.[0] ?? null;
		if (file && file.size > MAX_SIZE) {
			notify('Emotes should be under 512 KB');
			e.target.value = '';
			return;
		}
		newFile = file;
		if (file && !newName.trim()) newName = nameFromFile(file);
	}

	function add() {
		if (!newFile || !newNameValid) return;
		return act(async () => {
			const form = new FormData();
			form.append('name', cleanName(newName));
			form.append('file', newFile);
			const emote = await reeUpload('POST', 'reepresets/customemotes', form);
			notify(`:${emote.name}: added`, 'success');
			newName = '';
			newFile = null;
			if (fileInput) fileInput.value = '';
		}, 'Failed to add the emote');
	}

	function startRename(emote) {
		renaming = emote.id;
		renameValue = emote.name;
		confirming = null;
	}

	function rename(emote) {
		const name = cleanName(renameValue);
		if (name === emote.name) {
			renaming = null;
			return;
		}
		if (!NAME.test(name)) return notify('Emote names are 2 to 32 letters, digits or underscores');
		return act(async () => {
			await reeApi('PUT', `reepresets/customemotes/${emote.id}?name=${encodeURIComponent(name)}`);
			renaming = null;
		}, 'Failed to rename the emote');
	}

	const remove = emote =>
		act(async () => {
			await reeApi('DELETE', `reepresets/customemotes/${emote.id}`);
			confirming = null;
			notify(`:${emote.name}: deleted`, 'success');
		}, 'Failed to delete the emote');

	async function importDiscord() {
		importing = true;
		importResult = null;
		try {
			importResult = await reeApi('POST', 'reepresets/customemotes/discord');
			notify(
				importResult.added ? `Imported ${importResult.added} emotes from Discord` : 'No new emotes on Discord',
				importResult.failed.length ? 'error' : 'success'
			);
			await load();
		} catch (e) {
			notify(errorText(e, 'Failed to import from Discord'));
		} finally {
			importing = false;
		}
	}

	const selectOnMount = node => {
		node.focus();
		node.select();
	};

	function onRenameKeydown(e, emote) {
		if (e.key === 'Enter') rename(emote);
		if (e.key === 'Escape') {
			renameValue = emote.name;
			renaming = null;
		}
	}

	load();
</script>

<p class="mod-hint">
	Emotes everyone can use in preset descriptions and comments as <code>:name:</code>. A renamed or deleted emote shows as plain text in
	what was written with it.
</p>

<div class="emotes-tools">
	<form class="emote-add" on:submit|preventDefault={add}>
		<label class="emote-file" class:has-file={newFile} title="PNG, JPEG, WebP or GIF up to 512 KB, scaled down to 128px">
			{#if preview}
				<img src={preview} alt="" />
			{:else}
				<i class="fas fa-image"></i>
			{/if}
			<input bind:this={fileInput} type="file" accept={IMAGE_TYPES.join(',')} disabled={busy} on:change={onFile} />
		</label>
		<input type="text" bind:value={newName} placeholder="emote_name" maxlength="34" disabled={busy} aria-label="Emote name" />
		<button class="mod-button primary" type="submit" disabled={busy || !newFile || !newNameValid}
			><i class="fas fa-plus"></i> Add</button>
	</form>

	<button
		class="mod-button"
		disabled={importing || busy}
		on:click={importDiscord}
		title="Brings over the Discord server's emotes, skipping ones imported before">
		{#if importing}<Spinner />{:else}<i class="fab fa-discord"></i>{/if} Import from Discord
	</button>
</div>

{#if importResult && (importResult.renamed.length || importResult.failed.length)}
	<div class="import-result">
		<strong>Imported {importResult.added}, {importResult.existing} were here already.</strong>
		{#if importResult.renamed.length}
			<div>Renamed (name taken or not allowed): {importResult.renamed.join(', ')}</div>
		{/if}
		{#if importResult.failed.length}
			<div class="failed">Failed: {importResult.failed.join('; ')}</div>
		{/if}
		<button class="mod-button" on:click={() => (importResult = null)}>OK</button>
	</div>
{/if}

{#if !loaded}
	<div class="mod-message"><Spinner /></div>
{:else if error}
	<div class="mod-message">{error}</div>
{:else}
	<div class="mod-toolbar">
		<input type="text" bind:value={query} placeholder="Find an emote" aria-label="Find an emote" />
		<span class="mod-count">{shown.length} of {$customEmotes.length}</span>
	</div>

	{#if !$customEmotes.length}
		<div class="mod-message">No emotes yet. Import them from Discord or add one above.</div>
	{:else}
		<div class="emotes-grid">
			{#each shown as emote (emote.id)}
				<div class="emote-tile" class:confirming={confirming === emote.id}>
					<img src={emote.link} alt=":{emote.name}:" loading="lazy" />
					{#if renaming === emote.id}
						<input
							class="emote-rename"
							type="text"
							bind:value={renameValue}
							maxlength="34"
							use:selectOnMount
							disabled={busy}
							on:keydown={e => onRenameKeydown(e, emote)}
							on:blur={() => !busy && rename(emote)} />
					{:else}
						<span class="emote-name" title=":{emote.name}:">:{emote.name}:</span>
					{/if}
					<div class="emote-meta">
						{#if emote.fromDiscord}<span class="mod-badge" title="Imported from Discord"><i class="fab fa-discord"></i></span
							>{/if}
						{#if emote.animated}<span class="mod-badge">GIF</span>{/if}
					</div>
					{#if confirming === emote.id}
						<div class="emote-actions">
							<button class="mod-button danger" disabled={busy} on:click={() => remove(emote)}>Delete</button>
							<button class="mod-button" disabled={busy} on:click={() => (confirming = null)}>Keep</button>
						</div>
					{:else}
						<div class="emote-actions">
							<button
								class="icon-button"
								title="Rename"
								aria-label="Rename :{emote.name}:"
								disabled={busy}
								on:click={() => startRename(emote)}><i class="fas fa-pen"></i></button>
							<button
								class="icon-button danger"
								title="Delete"
								aria-label="Delete :{emote.name}:"
								disabled={busy}
								on:click={() => ((confirming = emote.id), (renaming = null))}><i class="fas fa-trash"></i></button>
						</div>
					{/if}
				</div>
			{:else}
				<div class="mod-message">No emotes match.</div>
			{/each}
		</div>
	{/if}
{/if}

<style>
	.mod-hint {
		margin: 0 0 0.8em;
		opacity: 0.7;
	}

	.emotes-tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.6em;
		margin-bottom: 0.8em;
	}

	.emote-add {
		display: flex;
		align-items: center;
		gap: 0.4em;
		flex: 1;
		max-width: 30em;
	}

	.emote-add input[type='text'] {
		flex: 1;
		min-width: 0;
	}

	.emote-file {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2.4em;
		height: 2.4em;
		border: 1px dashed color-mix(in srgb, var(--textColor, white) 35%, transparent);
		border-radius: 8px;
		cursor: pointer;
		overflow: hidden;
	}

	.emote-file.has-file {
		border-style: solid;
	}

	.emote-file img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.emote-file input {
		display: none;
	}

	.import-result {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.3em;
		margin-bottom: 0.8em;
		padding: 0.6em 0.8em;
		border-radius: 8px;
		background: color-mix(in srgb, var(--textColor, white) 6%, transparent);
	}

	.import-result .failed {
		color: #ff8a8a;
	}

	.emotes-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9em, 1fr));
		gap: 0.5em;
	}

	.emote-tile {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.3em;
		padding: 0.6em 0.4em 0.4em;
		border-radius: 10px;
		background: color-mix(in srgb, var(--textColor, white) 4%, transparent);
	}

	.emote-tile.confirming {
		outline: 1px solid #ff6b6b;
	}

	.emote-tile > img {
		width: 3em;
		height: 3em;
		object-fit: contain;
	}

	.emote-name {
		max-width: 100%;
		overflow: hidden;
		font-size: 0.85em;
		font-weight: 600;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.emote-rename {
		width: 100%;
		font-size: 0.85em;
	}

	.emote-meta {
		position: absolute;
		top: 0.3em;
		left: 0.3em;
		display: flex;
		gap: 0.2em;
		font-size: 0.75em;
	}

	.emote-actions {
		display: flex;
		gap: 0.2em;
	}

	.icon-button {
		padding: 0.2em 0.45em;
		border: none;
		border-radius: 4px;
		background: none;
		color: inherit;
		opacity: 0.55;
		cursor: pointer;
	}

	.icon-button:hover:not(:disabled) {
		opacity: 1;
		background: color-mix(in srgb, var(--textColor, white) 8%, transparent);
	}

	.icon-button.danger:hover:not(:disabled) {
		color: #ff6b6b;
	}

	code {
		padding: 0.05em 0.3em;
		border-radius: 4px;
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
	}
</style>
