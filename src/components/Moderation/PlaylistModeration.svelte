<script>
	import {createEventDispatcher} from 'svelte';
	import Button from '../Common/Button.svelte';
	import {reeApi} from '../../utils/reesabers';
	import {errorText, useNotify} from '../../utils/notify';

	export let playlist;

	const dispatch = createEventDispatcher();
	const notify = useNotify();

	let editing = false;
	let confirmUnpublish = false;
	let title = '';
	let description = '';
	let saving = false;

	async function run(method, path, body, done) {
		saving = true;
		try {
			await reeApi(method, `v2/playlist/${playlist.id}${path}`, body);
			notify(done, 'success');
			editing = false;
			confirmUnpublish = false;
			dispatch('changed');
		} catch (e) {
			notify(errorText(e));
		} finally {
			saving = false;
		}
	}

	function startEditing() {
		title = playlist.playlistTitle ?? '';
		description = playlist.playlistDescription ?? '';
		editing = true;
		confirmUnpublish = false;
	}

	const saveDetails = () => run('PATCH', '', {title: title.trim(), description: description.trim()}, 'Playlist updated');
	const removeCover = () => run('DELETE', '/cover', undefined, 'Cover removed');
	const unpublish = () => run('PATCH', '', {isPublic: false}, 'Playlist unpublished, only its owner sees it now');
</script>

<div class="playlist-moderation">
	<div class="moderation-bar">
		<span class="moderator-tag"><i class="fas fa-user-shield"></i> Moderator</span>
		<Button label="Edit details" iconFa="fas fa-pen" type="default" noMargin={true} disabled={saving} on:click={startEditing} />
		{#if playlist.image}
			<Button label="Remove cover" iconFa="fas fa-image" type="lessdanger" noMargin={true} disabled={saving} on:click={removeCover} />
		{/if}
		<Button
			label="Unpublish"
			iconFa="fas fa-eye-slash"
			type="danger"
			noMargin={true}
			disabled={saving}
			on:click={() => ((confirmUnpublish = true), (editing = false))} />
	</div>

	{#if confirmUnpublish}
		<div class="moderation-form">
			<span>Make it private? Its owner can publish it again, the change goes to the moderation log.</span>
			<div class="actions">
				<Button label="Unpublish" type="danger" noMargin={true} loading={saving} on:click={unpublish} />
				<Button label="Cancel" type="default" noMargin={true} disabled={saving} on:click={() => (confirmUnpublish = false)} />
			</div>
		</div>
	{/if}

	{#if editing}
		<div class="moderation-form">
			<input type="text" maxlength="200" placeholder="Title" bind:value={title} disabled={saving} />
			<textarea rows="3" maxlength="2000" placeholder="Description" bind:value={description} disabled={saving}></textarea>
			<div class="actions">
				<Button label="Save" type="primary" noMargin={true} loading={saving} disabled={!title.trim()} on:click={saveDetails} />
				<Button label="Cancel" type="default" noMargin={true} disabled={saving} on:click={() => (editing = false)} />
			</div>
		</div>
	{/if}
</div>

<style>
	.playlist-moderation {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		margin: 0.6em 0;
		padding: 0.5em 0.7em;
		border: 1px dashed rgba(255, 255, 255, 0.25);
		border-radius: 8px;
		background: rgba(0, 0, 0, 0.35);
	}

	.moderation-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5em;
	}

	.moderator-tag {
		margin-right: 0.3em;
		color: rgba(255, 255, 255, 0.85);
		font-weight: 600;
	}

	.moderation-form {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
	}

	.moderation-form input,
	.moderation-form textarea {
		width: 100%;
		padding: 0.4em 0.6em;
		color: white;
		background: rgba(0, 0, 0, 0.5);
		border: 1px solid rgba(255, 255, 255, 0.2);
		border-radius: 6px;
		font: inherit;
	}

	.actions {
		display: flex;
		gap: 0.5em;
	}
</style>
