<script>
	import {navigate} from 'svelte-routing';
	import {errorText} from '../../utils/notify';
	import {reeApi} from '../../utils/reesabers';
	import {permissionNames} from '../../utils/moderation';
	import Spinner from '../Common/Spinner.svelte';

	export let info;

	let roles = null;
	let error = null;

	async function load() {
		try {
			roles = await reeApi('GET', 'moderation/moderators');
			error = null;
		} catch (e) {
			error = errorText(e);
		}
	}

	function covers(role) {
		const targets = (role.areas ?? []).flatMap(area => info.reportTargets.filter(t => t.area === area));
		return [
			...targets.map(target => `${target.name} reports`),
			...(role.permissions ?? []).map(permission => permissionNames[permission] ?? permission),
		];
	}

	$: canManageAny = !!info?.manageableRoles?.length;

	load();
</script>

{#if !roles && !error}
	<div class="mod-message"><Spinner /></div>
{:else if error}
	<div class="mod-message">{error}</div>
{:else}
	<p class="mod-hint">
		Admins can do everything. Each moderator role covers the reports of its areas and its staff tools.
		{#if canManageAny}
			Grant and remove roles in the
			<a href="/moderation/roles" on:click|preventDefault={() => navigate('/moderation/roles')}>Roles</a> tab.
		{:else}
			Moderation heads and admins grant these roles.
		{/if}
	</p>
	<div class="mod-list">
		{#each roles as role (role.role)}
			{@const scope = covers(role)}
			<div class="mod-area">
				<div class="mod-area-header">
					<h3 class="mod-area-title">{role.name}</h3>
					<code class="mod-role-token">{role.role}</code>
					{#if role.canManage}
						<button class="mod-button mod-area-manage" on:click={() => navigate('/moderation/roles')}
							><i class="fas fa-user-gear"></i> Manage</button>
					{/if}
				</div>
				{#if role.description}<span class="mod-faded">{role.description}</span>{/if}
				{#if scope.length}
					<div class="mod-scope">
						{#each scope as item}<span class="mod-scope-item">{item}</span>{/each}
					</div>
				{/if}
				{#if role.players.length}
					<div class="mod-people">
						{#each role.players as player (player.id)}
							<span class="mod-person">
								{#if player.avatar}<img src={player.avatar} alt="" />{/if}
								<a href="/u/{player.id}" on:click|preventDefault={() => navigate(`/u/${player.id}`)}>{player.name}</a>
							</span>
						{/each}
					</div>
				{:else}
					<span class="mod-faded">Nobody yet</span>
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

	.mod-area-header {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5em;
	}

	.mod-area-title {
		margin: 0;
		font-size: 1.05em;
		font-weight: 700;
		text-transform: none;
	}

	.mod-role-token {
		padding: 0.05em 0.4em;
		border-radius: 4px;
		background: color-mix(in srgb, var(--textColor, white) 8%, transparent);
		font-size: 0.8em;
		opacity: 0.75;
	}

	.mod-area-manage {
		margin-left: auto;
		font-size: 0.85em;
	}

	.mod-scope {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3em;
		font-size: 0.8em;
	}

	.mod-scope-item {
		padding: 0.1em 0.5em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 999px;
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
		padding: 0.2em 0.6em 0.2em 0.25em;
		border-radius: 999px;
		background: color-mix(in srgb, var(--textColor, white) 7%, transparent);
	}

	.mod-person img {
		width: 1.5em;
		height: 1.5em;
		border-radius: 50%;
		object-fit: cover;
	}

	.mod-hint {
		margin: 0 0 0.6em;
		opacity: 0.7;
	}
</style>
