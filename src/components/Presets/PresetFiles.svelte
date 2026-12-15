<script>
	import {
		rootTypeNames,
		partOfRootType,
		formatFileSize,
		presetDownloadUrl,
		presetEditorUrl,
		PRESET_VISIBILITY,
	} from '../../utils/reesabers';
	import InstallPath from './InstallPath.svelte';

	export let preset;
	export let onPreview = null;

	$: openToAll = preset.visibility === PRESET_VISIBILITY.public && preset.status === 0;
	const editorUrl = (file, openToAll) => presetEditorUrl(preset.id, file.id, openToAll ? null : (file.link ?? null));

	const fileMeta = file =>
		[
			rootTypeNames[file.rootType] ?? 'Preset',
			formatFileSize(file.size),
			file.modVersion && `v${file.modVersion}+`,
			file.geometryCount && 'custom model',
		]
			.filter(Boolean)
			.join(' · ');
</script>

<div class="preset-files">
	<div class="preset-file-list">
		{#each preset.files as file (file.id)}
			<div class="preset-file">
				<div class="preset-file-info">
					<span class="preset-file-name" title={file.name}>{file.name}</span>
					<span class="preset-file-meta">
						<i class={partOfRootType(file.rootType).iconFa}></i>
						{fileMeta(file)}
					</span>
				</div>
				<div class="preset-file-actions">
					{#if onPreview}
						<button
							class="preset-file-icon"
							title="Preview this variant in 3D"
							aria-label="Preview this variant in 3D"
							on:click={() => onPreview(file.id)}><i class="fas fa-cube"></i></button>
					{/if}
					{#if preset.canModerate}
						<a
							class="preset-file-icon"
							href={editorUrl(file, openToAll)}
							target="_blank"
							rel="noopener noreferrer"
							title="Open {file.name} in the ReeSabers Editor to check what's inside"
							aria-label="Open {file.name} in the ReeSabers Editor"><i class="fas fa-screwdriver-wrench"></i></a>
					{/if}
					<a class="preset-file-download" href={presetDownloadUrl(preset.id, file.id)} title="Download {file.name}.reesaber">
						<i class="fas fa-download"></i>
						<span>Download</span>
					</a>
				</div>
			</div>
		{/each}
	</div>

	<details class="preset-install">
		<summary>How to install</summary>
		<p>
			<b>PC:</b> put the .reesaber file into
			<InstallPath />
		</p>
		<p>
			<b>Quest:</b> open <a href="https://mbf.bsquest.xyz/" target="_blank" rel="noopener noreferrer">MBF</a> and use its Upload Files
			button.
		</p>
		<p>Then pick the preset in the ReeSabers menu in game.</p>
	</details>
</div>

<style>
	.preset-files {
		display: flex;
		flex-direction: column;
		gap: 0.45em;
	}

	.preset-file-list {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(22em, 100%), 1fr));
		gap: 0.45em;
	}

	.preset-file {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6em;
		padding: 0.45em 0.6em;
		border-radius: 8px;
		background: color-mix(in srgb, var(--textColor, white) 5%, transparent);
	}

	.preset-file-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.preset-file-name {
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.preset-file-meta {
		font-size: 0.8em;
		opacity: 0.7;
	}

	.preset-file-actions {
		display: flex;
		align-items: center;
		gap: 0.35em;
		flex-shrink: 0;
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.preset-file-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		width: 2.1em;
		height: 2.1em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 6px;
		background: none;
		color: inherit;
		cursor: pointer;
	}

	.preset-file-icon:hover {
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
		color: inherit;
	}

	.preset-file-download {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.4em 0.8em;
		border-radius: 6px;
		background: var(--beatleader-primary);
		color: #fff;
		font-weight: 600;
		white-space: nowrap;
	}

	.preset-file-download:hover {
		filter: brightness(1.15);
		color: #fff;
	}

	.preset-install {
		margin-top: 0.2em;
		font-size: 0.85em;
		opacity: 0.85;
	}

	.preset-install summary {
		cursor: pointer;
	}

	.preset-install p {
		margin: 0.3em 0 0;
	}
</style>
