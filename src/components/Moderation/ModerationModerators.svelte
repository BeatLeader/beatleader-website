<script>
	import {navigate} from 'svelte-routing';
	import {errorText, useNotify} from '../../utils/notify';
	import {reeApi} from '../../utils/reesabers';
	import {findPlayer} from '../../utils/moderation';
	import Spinner from '../Common/Spinner.svelte';

	export let info;

	const notify = useNotify();

	let areas = null;
	let error = null;
	let inputs = {};
	let busy = false;

	const moderatorUrl = (area, player) => `moderation/moderators?playerId=${encodeURIComponent(player.id)}&area=${area}`;

	async function load() {
		try {
			areas = await reeApi('GET', 'moderation/moderators');
			error = null;
		} catch (e) {
			error = errorText(e);
		}
	}

	async function add(area) {
		busy = true;
		try {
			const player = await findPlayer(inputs[area]);
			if (!player) return notify('No such player');
			await reeApi('POST', moderatorUrl(area, player));
			inputs[area] = '';
			notify(`${player.name} is a moderator now`, 'success');
			await load();
		} catch (e) {
			notify(errorText(e));
		} finally {
			busy = false;
		}
	}

	async function remove(area, player) {
		busy = true;
		try {
			await reeApi('DELETE', moderatorUrl(area, player));
			notify(`${player.name} is no longer a moderator`, 'success');
			await load();
		} catch (e) {
			notify(errorText(e));
		} finally {
			busy = false;
		}
	}

	load();
</script>

{#if !areas && !error}
	<div class="mod-message"><Spinner /></div>
{:else if error}
	<div class="mod-message">{error}</div>
{:else}
	<p class="mod-hint">
		Admins moderate every area. Moderators of an area handle its reports, hidden content and restrictions.
		{#if info.admin}
			Staff roles and the role history are in the
			<a href="/admin/roles" on:click|preventDefault={() => navigate('/admin/roles')}>admin panel</a>.
		{/if}
	</p>
	<div class="mod-list">
		{#each areas as area (area.area)}
			<div class="mod-area">
				<h3 class="mod-area-title">{area.name}</h3>
				{#if area.players.length}
					<div class="mod-people">
						{#each area.players as player (player.id)}
							<span class="mod-person">
								{#if player.avatar}<img src={player.avatar} alt="" />{/if}
								<a href="/u/{player.id}" on:click|preventDefault={() => navigate(`/u/${player.id}`)}>{player.name}</a>
								{#if info.admin}
									<button
										title="Remove moderator"
										aria-label="Remove moderator"
										disabled={busy}
										on:click={() => remove(area.area, player)}><i class="fas fa-xmark"></i></button>
								{/if}
							</span>
						{/each}
					</div>
				{:else}
					<span class="mod-faded">No moderators yet</span>
				{/if}
				{#if info.admin}
					<form class="mod-add" on:submit|preventDefault={() => add(area.area)}>
						<input type="text" bind:value={inputs[area.area]} placeholder="Player ID, alias or profile link" />
						<button class="mod-button primary" type="submit" disabled={busy || !inputs[area.area]?.trim()}
							>Make moderator</button>
					</form>
				{/if}
			</div>
		{/each}
	</div>
{/if}

<style>
	.mod-area {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		padding: 0.7em;
		border-radius: 10px;
		background: color-mix(in srgb, var(--textColor, white) 4%, transparent);
	}

	.mod-area-title {
		margin: 0;
		font-size: 1.05em;
		font-weight: 700;
		text-transform: none;
	}

	.mod-people {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4em;
	}

	.mod-person {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.2em 0.3em 0.2em 0.25em;
		border-radius: 999px;
		background: color-mix(in srgb, var(--textColor, white) 7%, transparent);
	}

	.mod-person img {
		width: 1.5em;
		height: 1.5em;
		border-radius: 50%;
		object-fit: cover;
	}

	.mod-person button {
		border: none;
		background: none;
		color: inherit;
		opacity: 0.6;
		cursor: pointer;
	}

	.mod-person button:hover {
		opacity: 1;
		color: #ff6b6b;
	}

	.mod-add {
		display: flex;
		gap: 0.4em;
		max-width: 34em;
	}

	.mod-add input {
		flex: 1;
	}

	.mod-hint {
		margin: 0 0 0.6em;
		opacity: 0.7;
	}
</style>
