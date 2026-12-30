<script>
	import {createEventDispatcher, onDestroy} from 'svelte';
	import {navigate} from 'svelte-routing';
	import {errorText, useNotify} from '../../utils/notify';
	import {
		presetTags,
		rootTypeNames,
		partOfRootType,
		formatFileSize,
		reeApi,
		reeUpload,
		PRESET_LIMITS,
		presetVisibilities,
		PRESET_VISIBILITY,
		presetPageUrl,
		setPresetKey,
	} from '../../utils/reesabers';
	import {inspectReesaber, inspectMedia} from '../../utils/reesaber-inspect';
	import {loadModerationInfo, myRestriction, describeRestriction, RESTRICTION_POST_PRESETS} from '../../utils/moderation';
	import createAccountStore from '../../stores/beatleader/account';
	import {openLightbox} from '../../utils/lightbox';
	import Markdown from './Markdown.svelte';
	import PresetPicker from './PresetPicker.svelte';
	import CollaboratorPicker from './CollaboratorPicker.svelte';
	import EmotePicker from './EmotePicker.svelte';
	import TextAssist from './TextAssist.svelte';

	export let preset = null;

	const MAX_COLLABORATORS = 10;

	const dispatch = createEventDispatcher();
	const notify = useNotify();
	const account = createAccountStore();
	const editing = !!preset;

	let name = preset?.name ?? '';
	let description = preset?.description ?? '';
	let tags = preset?.tags ?? 0;
	let commentsLocked = false;
	let remix = preset?.remixOf ?? null;
	let collaborators = (preset?.collaborators ?? []).map(c => ({...c}));
	let visibility = preset?.visibility ?? PRESET_VISIBILITY.public;
	let newLink = false;
	let descriptionTab = 'write';
	let descriptionArea;

	let newFiles = [];
	let newMedia = [];
	let files = preset ? preset.files.map(f => ({...f})) : [];
	let media = preset ? preset.media.map(m => ({...m})) : [];

	let busy = false;
	let checking = false;
	let restriction = null;
	let progress = null;
	let dragOver = false;
	let fileInput;
	let mediaInput;
	let replaceInput;
	let replaceTarget = null;

	loadModerationInfo()
		.then(info => (restriction = preset?.moderatorEdit ? null : myRestriction(info, RESTRICTION_POST_PRESETS)))
		.catch(() => {});

	$: visibilityOption = presetVisibilities.find(option => option.value === visibility) ?? presetVisibilities[0];
	$: canManage = !editing || !!preset?.canManage;
	$: gallery = editing ? media : newMedia;
	$: percent = Math.round(progress * 100);

	const toMB = bytes => bytes / 1024 / 1024;
	const isPresetFile = file => file.name.toLowerCase().endsWith('.reesaber');
	const baseName = file => file.name.replace(/\.reesaber$/i, '');
	const variantName = file => baseName(file).trim().slice(0, 64);
	const nameFromFile = file => baseName(file).replace(/_+/g, ' ').trim().slice(0, 64);
	const localFile = item => ({...item, key: crypto.randomUUID(), name: variantName(item.file)});
	const localMedia = ({file, video}) => ({file, key: crypto.randomUUID(), video, url: URL.createObjectURL(file)});
	const onProgress = p => (progress = p);
	const moveUp = (list, index) =>
		index > 0 ? [...list.slice(0, index - 1), list[index], list[index - 1], ...list.slice(index + 1)] : list;

	const fromInput = handler => e => {
		handler(e.target.files);
		e.target.value = '';
	};

	function reject(file, error) {
		notify(`${file.name}: ${error}`);
		return null;
	}

	function validFile(file) {
		if (!isPresetFile(file)) {
			notify(`${file.name}: only .reesaber files, re-save older presets with the latest ReeSabers`);
			return false;
		}
		if (file.size > PRESET_LIMITS.fileSize) {
			notify(`${file.name} is larger than ${toMB(PRESET_LIMITS.fileSize)} MB`);
			return false;
		}
		return true;
	}

	function withinLimit(count, limit, what) {
		if (count <= limit) return true;
		notify(`Up to ${limit} ${what} per preset`);
		return false;
	}

	async function checkFile(file) {
		const result = await inspectReesaber(file);
		return result.ok ? result : reject(file, result.error);
	}

	async function checkMedia(file) {
		const result = await inspectMedia(file);
		if (!result.ok) return reject(file, result.error);
		const limit = result.video ? PRESET_LIMITS.videoSize : PRESET_LIMITS.imageSize;
		return file.size > limit ? reject(file, `${result.video ? 'videos' : 'images'} should be under ${toMB(limit)} MB`) : result;
	}

	async function checkAll(list, check) {
		checking = true;
		try {
			const passed = [];
			for (const file of list) {
				const result = await check(file);
				if (result) passed.push({file, ...result});
			}
			return passed;
		} finally {
			checking = false;
		}
	}

	function formOf(field, items) {
		const form = new FormData();
		items.forEach(item => form.append(field, item.file));
		return form;
	}

	async function run(task, withProgress = false) {
		busy = true;
		if (withProgress) progress = 0;
		try {
			await task();
		} catch (e) {
			notify(errorText(e));
		} finally {
			busy = false;
			if (withProgress) progress = null;
		}
	}

	function applyServerPreset(updated) {
		const names = new Map(files.map(f => [f.id, f.name]));
		files = updated.files.map(f => ({...f, name: names.get(f.id) ?? f.name}));
		media = updated.media.map(m => ({...m}));
		preset = updated;
		dispatch('changed', updated);
	}

	const upload = (method, url, form) => run(async () => applyServerPreset(await reeUpload(method, url, form, onProgress)), true);
	const removeServerItem = url => run(async () => applyServerPreset(await reeApi('DELETE', url)));

	async function addFiles(list) {
		const candidates = [...list].filter(validFile);
		const count = (editing ? files : newFiles).length + candidates.length;
		if (!candidates.length || !withinLimit(count, PRESET_LIMITS.files, 'variants')) return;
		const accepted = await checkAll(candidates, checkFile);
		if (!accepted.length) return;
		if (!name.trim()) name = nameFromFile(accepted[0].file);

		if (editing) await upload('POST', `reepreset/${preset.id}/files`, formOf('files', accepted));
		else newFiles = [...newFiles, ...accepted.map(localFile)];
	}

	async function addMedia(list) {
		const candidates = [...list];
		const count = gallery.length + candidates.length;
		if (!candidates.length || !withinLimit(count, PRESET_LIMITS.media, 'images and videos')) return;
		const accepted = await checkAll(candidates, checkMedia);
		if (!accepted.length) return;

		if (editing) await upload('POST', `reepreset/${preset.id}/media`, formOf('media', accepted));
		else newMedia = [...newMedia, ...accepted.map(localMedia)];
	}

	async function replaceFile(list) {
		const file = list[0];
		const target = replaceTarget;
		replaceTarget = null;
		if (!file || !target || !validFile(file)) return;
		const accepted = await checkAll([file], checkFile);
		if (accepted.length) await upload('PUT', `reepreset/${preset.id}/files/${target}`, formOf('file', accepted));
	}

	function pickReplacement(fileId) {
		replaceTarget = fileId;
		replaceInput.click();
	}

	function removeLocal(list, item) {
		if (item.url) URL.revokeObjectURL(item.url);
		return list.filter(i => i !== item);
	}

	function moveMedia(index) {
		if (editing) media = moveUp(media, index);
		else newMedia = moveUp(newMedia, index);
	}

	function removeMedia(item) {
		if (editing) removeServerItem(`reepreset/${preset.id}/media/${item.id}`);
		else newMedia = removeLocal(newMedia, item);
	}

	function addAny(list) {
		addFiles(list.filter(isPresetFile));
		addMedia(list.filter(f => !isPresetFile(f)));
	}

	function onDrop(e) {
		dragOver = false;
		addAny([...(e.dataTransfer?.files ?? [])]);
	}

	function onPaste(e) {
		if (e.defaultPrevented) return;
		const pasted = [...(e.clipboardData?.files ?? [])];
		if (!pasted.length) return;
		e.preventDefault();
		if (restriction) notify('Moderators restricted you from publishing and editing presets');
		else if (busy || checking) notify('Please wait until the last files are added');
		else addAny(pasted);
	}

	const isVideo = item => (editing ? item.type === 1 : item.video);
	const mediaSrc = item => (editing ? item.link : item.url);

	function magnifyMedia(item) {
		const pictures = gallery.filter(m => !isVideo(m));
		openLightbox(
			pictures.map(m => ({src: mediaSrc(m)})),
			pictures.indexOf(item)
		);
	}

	async function copyShareLink() {
		try {
			await navigator.clipboard.writeText(presetPageUrl(preset.id, preset.linkKey));
			notify('Link copied', 'success');
		} catch {
			notify('Failed to copy the link');
		}
	}

	function submit() {
		const trimmed = name.trim();
		if (trimmed.length < 2 || trimmed.length > 64) notify('Please keep the name from 2 to 64 characters long');
		else if (editing) save(trimmed);
		else publish(trimmed);
	}

	async function saveCollaborators() {
		const url = playerId => `reepreset/${preset.id}/collaborators/${encodeURIComponent(playerId)}`;
		const kept = new Set(collaborators.map(c => c.player.id));
		for (const c of preset.collaborators ?? []) if (!kept.has(c.player.id)) await reeApi('DELETE', url(c.player.id));
		for (const c of collaborators) if (c.added) await reeApi('PUT', url(c.player.id));
	}

	function save(trimmed) {
		return run(async () => {
			if (canManage) await saveCollaborators();
			const updated = await reeApi('PUT', `reepreset/${preset.id}`, {
				name: trimmed,
				description,
				tags,
				remixOf: remix?.id ?? 0,
				fileOrder: files.map(f => f.id),
				mediaOrder: media.map(m => m.id),
				fileNames: Object.fromEntries(files.map(f => [f.id, f.name])),
				visibility: canManage ? visibility : undefined,
				newLink: (canManage && newLink) || undefined,
			});
			setPresetKey(updated.id, updated.linkKey ?? null);
			newLink = false;
			collaborators = (updated.collaborators ?? []).map(c => ({...c}));
			dispatch('saved', updated);
		});
	}

	function publish(trimmed) {
		if (!newFiles.length) {
			notify('Attach at least one .reesaber file');
			return;
		}
		const totalSize = [...newFiles, ...newMedia].reduce((sum, item) => sum + item.file.size, 0);
		if (totalSize > PRESET_LIMITS.requestSize) {
			notify(`All files together should be under ${toMB(PRESET_LIMITS.requestSize)} MB, add the rest after publishing`);
			return;
		}

		const form = new FormData();
		Object.entries({name: trimmed, description, tags, commentsLocked, visibility}).forEach(([key, value]) => form.append(key, value));
		if (remix?.id) form.append('remixOf', remix.id);
		collaborators.forEach(c => form.append('collaborators', c.player.id));
		newFiles.forEach(item => {
			form.append('files', item.file);
			form.append('names', item.name.trim());
		});
		newMedia.forEach(item => form.append('media', item.file));

		return run(async () => {
			const created = await reeUpload('POST', 'reepreset', form, onProgress);
			notify('Preset published', 'success');
			navigate(`/reepreset/${created.id}`);
		}, true);
	}

	onDestroy(() => newMedia.forEach(item => URL.revokeObjectURL(item.url)));
</script>

<svelte:window on:paste={onPaste} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="preset-editor content-box"
	class:drag-over={dragOver}
	on:dragover|preventDefault={() => (dragOver = true)}
	on:dragleave={e => !e.currentTarget.contains(e.relatedTarget) && (dragOver = false)}
	on:drop|preventDefault={onDrop}>
	{#if editing && preset?.moderatorEdit}
		<div class="editor-moderating">
			<i class="fas fa-user-shield"></i>
			<span>You're editing {preset.owner.name}'s preset as a moderator, the changes go to the moderation log.</span>
		</div>
	{/if}
	{#if restriction}
		<div class="editor-restricted">
			<i class="fas fa-user-lock"></i>
			<span>Moderators restricted you from publishing and editing presets{describeRestriction(restriction)}.</span>
		</div>
	{/if}
	<label class="editor-field">
		<span class="editor-label">Name</span>
		<input type="text" bind:value={name} maxlength="64" placeholder="My awesome sabers" />
	</label>

	<div class="editor-field">
		<span class="editor-label">
			Preset files
			<small
				>.reesaber, one per variant (colours, Quest/PC versions...). The first one is the main version. Up to {PRESET_LIMITS.files},
				{toMB(PRESET_LIMITS.fileSize)} MB each.</small>
		</span>
		<div class="editor-list">
			{#if editing}
				{#each files as file, index (file.id)}
					<div class="editor-row">
						<i class="{partOfRootType(file.rootType).iconFa} editor-row-icon" title={rootTypeNames[file.rootType]}></i>
						<input class="editor-row-name" type="text" bind:value={file.name} maxlength="64" />
						<span class="editor-row-meta">{rootTypeNames[file.rootType]} · {formatFileSize(file.size)}</span>
						<button
							class="editor-icon-button"
							title="Move up"
							aria-label="Move up"
							disabled={busy || index === 0}
							on:click={() => (files = moveUp(files, index))}><i class="fas fa-arrow-up"></i></button>
						<button
							class="editor-icon-button"
							title="Upload a new version"
							aria-label="Upload a new version"
							disabled={busy}
							on:click={() => pickReplacement(file.id)}><i class="fas fa-file-arrow-up"></i></button>
						<button
							class="editor-icon-button danger"
							title="Delete this variant"
							aria-label="Delete this variant"
							disabled={busy || files.length === 1}
							on:click={() => removeServerItem(`reepreset/${preset.id}/files/${file.id}`)}
							><i class="fas fa-trash"></i></button>
					</div>
				{/each}
			{:else}
				{#each newFiles as item (item.key)}
					<div class="editor-row">
						<i
							class="{item.rootType == null ? 'fas fa-file' : partOfRootType(item.rootType).iconFa} editor-row-icon"
							title={rootTypeNames[item.rootType] ?? ''}></i>
						<input
							class="editor-row-name"
							type="text"
							bind:value={item.name}
							maxlength="64"
							placeholder={variantName(item.file)}
							title="Variant name, from {item.file.name}" />
						<span class="editor-row-meta"
							>{[rootTypeNames[item.rootType], formatFileSize(item.file.size), item.modVersion && `v${item.modVersion}+`]
								.filter(Boolean)
								.join(' · ')}</span>
						<button
							class="editor-icon-button danger"
							title="Remove"
							aria-label="Remove"
							disabled={busy}
							on:click={() => (newFiles = removeLocal(newFiles, item))}><i class="fas fa-xmark"></i></button>
					</div>
				{/each}
			{/if}
			<button class="editor-add" disabled={busy || checking || !!restriction} on:click={() => fileInput.click()}>
				{#if checking}<i class="fas fa-spinner fa-spin"></i> Checking files...{:else}<i class="fas fa-plus"></i> Add .reesaber files{/if}
			</button>
		</div>
	</div>

	<div class="editor-field">
		<span class="editor-label">
			Gallery
			<small
				>Screenshots and short videos. The first image is the cover. PNG, JPEG, GIF or WebP up to {toMB(PRESET_LIMITS.imageSize)} MB,
				MP4 or WebM up to {toMB(PRESET_LIMITS.videoSize)} MB. Drop files anywhere on this form or paste them with Ctrl+V.</small>
		</span>
		<div class="editor-gallery">
			{#each gallery as item, index (editing ? item.id : item.key)}
				{@const src = mediaSrc(item)}
				<div class="editor-media">
					{#if isVideo(item)}
						<!-- svelte-ignore a11y_media_has_caption -->
						<video {src} muted preload="metadata"></video>
						<i class="fas fa-play editor-media-play"></i>
					{:else}
						<button class="editor-media-zoom" title="Click to enlarge" aria-label="Enlarge" on:click={() => magnifyMedia(item)}>
							<img {src} alt="" />
						</button>
					{/if}
					<div class="editor-media-actions">
						<button title="Move left" aria-label="Move left" disabled={busy || index === 0} on:click={() => moveMedia(index)}
							><i class="fas fa-arrow-left"></i></button>
						<button title="Remove" aria-label="Remove" disabled={busy} on:click={() => removeMedia(item)}
							><i class="fas fa-trash"></i></button>
					</div>
				</div>
			{/each}
			<button class="editor-media editor-add-media" disabled={busy || checking || !!restriction} on:click={() => mediaInput.click()}>
				<i class="fas fa-photo-film"></i>
				<span>Add images or videos</span>
			</button>
		</div>
	</div>

	<div class="editor-field">
		<span class="editor-label">
			Description
			<span class="editor-tabs">
				{#if descriptionTab === 'write'}<EmotePicker textarea={descriptionArea} align="right" />{/if}
				<button class:active={descriptionTab === 'write'} on:click={() => (descriptionTab = 'write')}>Write</button>
				<button class:active={descriptionTab === 'preview'} on:click={() => (descriptionTab = 'preview')}>Preview</button>
			</span>
		</span>
		{#if descriptionTab === 'write'}
			<TextAssist textarea={descriptionArea}>
				<textarea
					bind:this={descriptionArea}
					bind:value={description}
					maxlength="10000"
					rows="7"
					placeholder="What it looks like, which ReeSabers version it needs, credits... Markdown works: **bold**, *italic*, # headings, - lists, links, @mentions and :emotes:. Left empty, the description saved in the file is used."
				></textarea>
			</TextAssist>
		{:else}
			<div class="editor-preview">
				{#if description.trim()}<Markdown text={description} />{:else}<em>Nothing to preview</em>{/if}
			</div>
		{/if}
	</div>

	<div class="editor-field">
		<span class="editor-label">Style <small>Optional. What it replaces in game is read from the files.</small></span>
		<div class="editor-chips">
			{#each presetTags as tag}
				<button class="editor-chip" class:active={tags & tag.bit} on:click={() => (tags ^= tag.bit)}
					><i class={tag.iconFa}></i>{tag.label}</button>
			{/each}
		</div>
	</div>

	<div class="editor-field">
		<span class="editor-label">Remix of <small>Optional. The preset this one is based on.</small></span>
		<PresetPicker bind:value={remix} excludeId={preset?.id ?? null} />
	</div>

	{#if canManage}
		<div class="editor-field">
			<span class="editor-label"
				>Co-authors <small
					>Optional. Players who made it with you, up to {MAX_COLLABORATORS}. Each gets an invite in their My presets and is
					listed as an author once they accept.</small
				></span>
			<CollaboratorPicker
				bind:value={collaborators}
				ownerId={preset?.owner?.id ?? $account?.id ?? null}
				limit={MAX_COLLABORATORS}
				disabled={busy} />
		</div>
	{/if}

	{#if canManage}
		<div class="editor-field">
			<span class="editor-label">Who can open it <small>{visibilityOption.text}</small></span>
			<div class="editor-chips">
				{#each presetVisibilities as option}
					<button class="editor-chip" class:active={visibility === option.value} on:click={() => (visibility = option.value)}
						><i class={option.icon}></i>{option.label}</button>
				{/each}
			</div>
			{#if editing && visibility === PRESET_VISIBILITY.link}
				{#if preset.linkKey}
					<div class="editor-link">
						<input
							type="text"
							readonly
							value={presetPageUrl(preset.id, preset.linkKey)}
							on:focus={e => e.currentTarget.select()} />
						<button class="editor-add" on:click={copyShareLink}><i class="fas fa-copy"></i>Copy</button>
					</div>
					<label class="editor-checkbox">
						<input type="checkbox" bind:checked={newLink} />
						Make a new link when saving, the old one stops working
					</label>
				{:else}
					<small class="editor-hint">The link shows up here once you save.</small>
				{/if}
			{/if}
		</div>
	{/if}

	{#if !editing}
		<label class="editor-checkbox">
			<input type="checkbox" bind:checked={commentsLocked} />
			Lock comments
		</label>
	{/if}

	{#if progress != null}
		<div class="editor-progress"><div class="editor-progress-bar" style:width="{percent}%"></div></div>
	{/if}

	<div class="editor-buttons">
		{#if editing}
			<button class="editor-button" disabled={busy} on:click={() => dispatch('cancel')}>Close</button>
		{/if}
		<button class="editor-button primary" disabled={busy || checking || !!restriction} on:click={submit}>
			{#if busy && progress != null}
				Uploading {percent}%
			{:else if editing}
				Save changes
			{:else}
				Publish
			{/if}
		</button>
	</div>

	<input class="editor-hidden" type="file" accept=".reesaber" multiple bind:this={fileInput} on:change={fromInput(addFiles)} />
	<input
		class="editor-hidden"
		type="file"
		accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime"
		multiple
		bind:this={mediaInput}
		on:change={fromInput(addMedia)} />
	<input class="editor-hidden" type="file" accept=".reesaber" bind:this={replaceInput} on:change={fromInput(replaceFile)} />
</div>

<style>
	.preset-editor {
		display: flex;
		flex-direction: column;
		gap: 1.1em;
		padding: 1em;
		border-radius: 12px;
		background: var(--foreground);
		outline: 2px dashed transparent;
		transition: outline-color 0.15s;
	}

	.preset-editor.drag-over {
		outline-color: var(--beatleader-primary);
	}

	.editor-field {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
	}

	.editor-label {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.5em;
		font-weight: 600;
	}

	.editor-label small {
		font-weight: 400;
		opacity: 0.6;
	}

	input[type='text'],
	textarea {
		width: 100%;
		padding: 0.5em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
		color: inherit;
		font: inherit;
	}

	input[type='text']:focus,
	textarea:focus {
		outline: none;
		border-color: var(--beatleader-primary);
	}

	textarea {
		resize: vertical;
	}

	input[type='text']::placeholder,
	textarea::placeholder {
		color: inherit;
		opacity: 0.4;
	}

	.editor-preview {
		min-height: 6em;
		padding: 0.6em 0.8em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 10%, transparent);
		border-radius: 8px;
	}

	.editor-tabs {
		display: inline-flex;
		align-items: center;
		gap: 0.2em;
		margin-left: auto;
	}

	.editor-tabs button {
		padding: 0.15em 0.6em;
		border: none;
		border-radius: 4px;
		background: none;
		color: inherit;
		opacity: 0.6;
		cursor: pointer;
	}

	.editor-tabs button.active {
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
		opacity: 1;
	}

	.editor-list {
		display: flex;
		flex-direction: column;
		gap: 0.35em;
	}

	.editor-row {
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.35em 0.5em;
		border-radius: 8px;
		background: color-mix(in srgb, var(--textColor, white) 5%, transparent);
	}

	.editor-row-icon {
		width: 1.2em;
		text-align: center;
		opacity: 0.8;
	}

	input.editor-row-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 0.25em 0.5em;
	}

	.editor-row-meta {
		font-size: 0.8em;
		opacity: 0.6;
		white-space: nowrap;
	}

	.editor-icon-button {
		width: 2em;
		height: 2em;
		flex-shrink: 0;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 12%, transparent);
		border-radius: 6px;
		background: none;
		color: inherit;
		cursor: pointer;
	}

	.editor-icon-button:hover:not(:disabled) {
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
	}

	.editor-icon-button.danger:hover:not(:disabled) {
		color: #ff5c5c;
	}

	.editor-icon-button:disabled {
		opacity: 0.35;
		cursor: default;
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.editor-gallery {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10em, 1fr));
		gap: 0.5em;
	}

	.editor-media {
		position: relative;
		aspect-ratio: 16 / 9;
		border-radius: 8px;
		overflow: hidden;
		background: #111;
	}

	.editor-media img,
	.editor-media video {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.editor-media-zoom {
		display: block;
		width: 100%;
		height: 100%;
		padding: 0;
		border: none;
		background: none;
		cursor: zoom-in;
	}

	.editor-media-play {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		text-shadow: 0 0 6px #000;
	}

	.editor-media-actions {
		position: absolute;
		top: 0.3em;
		right: 0.3em;
		display: flex;
		gap: 0.2em;
	}

	.editor-media-actions button {
		width: 1.9em;
		height: 1.9em;
		border: none;
		border-radius: 50%;
		background: #000000b3;
		color: #fff;
		cursor: pointer;
	}

	.editor-media-actions button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.editor-add,
	.editor-add-media {
		border: 1px dashed color-mix(in srgb, var(--textColor, white) 25%, transparent);
		background: none;
		color: inherit;
		cursor: pointer;
	}

	.editor-add:hover:not(:disabled),
	.editor-add-media:hover:not(:disabled) {
		border-color: var(--beatleader-primary);
	}

	.editor-add {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		align-self: flex-start;
		font-family: inherit;
		padding: 0.4em 0.9em;
		border-radius: 8px;
	}

	.editor-add-media {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.3em;
		font-size: 0.85em;
	}

	.editor-add-media i {
		font-size: 1.5em;
	}

	.editor-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35em;
	}

	.editor-link {
		display: flex;
		gap: 0.4em;
	}

	.editor-link input {
		flex: 1;
		min-width: 0;
		font-family: monospace;
		font-size: 0.85em;
	}

	.editor-link .editor-add {
		align-self: stretch;
	}

	.editor-hint {
		opacity: 0.6;
	}

	.editor-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		font-family: inherit;
		padding: 0.3em 0.75em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 999px;
		background: color-mix(in srgb, var(--textColor, white) 5%, transparent);
		color: inherit;
		cursor: pointer;
	}

	.editor-chip.active {
		border-color: var(--beatleader-primary);
		background: color-mix(in srgb, var(--beatleader-primary) 30%, transparent);
	}

	.editor-checkbox {
		display: flex;
		align-items: center;
		gap: 0.5em;
		cursor: pointer;
	}

	.editor-progress {
		height: 6px;
		border-radius: 3px;
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
		overflow: hidden;
	}

	.editor-progress-bar {
		height: 100%;
		background: var(--beatleader-primary);
		transition: width 0.2s;
	}

	.editor-buttons {
		display: flex;
		justify-content: flex-end;
		gap: 0.5em;
	}

	.editor-button {
		padding: 0.55em 1.3em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 999px;
		background: none;
		color: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.editor-button.primary {
		border-color: transparent;
		background: var(--beatleader-primary);
		color: #fff;
	}

	.editor-button:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.editor-hidden {
		display: none;
	}

	.editor-restricted,
	.editor-moderating {
		display: flex;
		align-items: center;
		gap: 0.6em;
		padding: 0.6em 0.9em;
		border: 1px solid #c0392b;
		border-radius: 8px;
		background: #c0392b40;
	}

	.editor-moderating {
		border-color: var(--beatleader-primary);
		background: color-mix(in srgb, var(--beatleader-primary) 25%, transparent);
	}
</style>
