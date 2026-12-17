<script>
	import {navigate} from 'svelte-routing';
	import {errorText, useNotify} from '../../utils/notify';
	import {reeApi} from '../../utils/reesabers';
	import {findPlayer} from '../../utils/moderation';
	import {dateFromUnix, formatDateRelative} from '../../utils/date';
	import {formatNumber} from '../../utils/format';
	import Spinner from '../Common/Spinner.svelte';
	import Pager from '../Common/Pager.svelte';
	import Avatar from '../Common/Avatar.svelte';
	import PlayerNameWithFlag from '../Common/PlayerNameWithFlag.svelte';
	import Select from '../Settings/Select.svelte';

	const historyPerPage = 20;
	const GRANTED = 1;

	const notify = useNotify();

	let roles = null;
	let error = null;
	let busy = false;

	let playerInput = '';
	let role = null;
	let note = '';
	let playerField;

	let removing = null;
	let removeNote = '';

	let history = null;
	let historyTotal = 0;
	let historyPage = 1;
	let historyRole = 'all';
	let historyLoading = false;
	let historyError = null;
	let lastHistoryRequest = null;

	$: groups = groupRoles(roles);
	$: roleOptions = (roles ?? []).map(r => ({value: r.role, name: r.name, icon: r.areas?.length ? 'fa-shield-halved' : 'fa-user-tie'}));
	$: historyOptions = [{value: 'all', name: 'All roles', icon: 'fa-layer-group'}, ...roleOptions];
	$: loadHistory(historyPage, historyRole);

	async function loadRoles() {
		try {
			roles = await reeApi('GET', 'admin/roles');
			error = null;
			if (!role || !roles.some(r => r.role === role)) role = roles[0]?.role ?? null;
		} catch (e) {
			error = errorText(e);
		}
	}

	async function loadHistory(page, roleFilter) {
		const params = new URLSearchParams({page, count: historyPerPage});
		if (roleFilter !== 'all') params.set('role', roleFilter);

		const request = (lastHistoryRequest = params.toString());
		historyLoading = true;
		try {
			const result = await reeApi('GET', `admin/roles/history?${params}`);
			if (request !== lastHistoryRequest) return;
			history = result.data;
			historyTotal = result.metadata.total;
			historyError = null;
		} catch (e) {
			if (request === lastHistoryRequest) historyError = errorText(e);
		} finally {
			if (request === lastHistoryRequest) historyLoading = false;
		}
	}

	function refresh() {
		loadRoles();
		loadHistory(historyPage, historyRole);
	}

	async function add() {
		const info = roles?.find(r => r.role === role);
		if (!info) return;
		busy = true;
		try {
			const player = await findPlayer(playerInput);
			if (!player) return notify('No such player');
			if (info.players.some(h => h.player.id === player.id)) return notify(`${player.name} is already in ${info.name}`);
			await reeApi('POST', roleUrl(info, player.id, note));
			notify(`${player.name} added to ${info.name}`, 'success');
			playerInput = '';
			note = '';
			refresh();
		} catch (e) {
			notify(errorText(e));
		} finally {
			busy = false;
		}
	}

	async function remove(info, holder) {
		busy = true;
		try {
			await reeApi('DELETE', roleUrl(info, holder.player.id, removeNote));
			notify(`${holder.player.name} removed from ${info.name}`, 'success');
			removing = null;
			removeNote = '';
			refresh();
		} catch (e) {
			notify(errorText(e));
		} finally {
			busy = false;
		}
	}

	function startRemoving(info, holder) {
		removing = {role: info.role, id: holder.player.id};
		removeNote = '';
	}

	function pickRole(info) {
		role = info.role;
		playerField?.focus();
		playerField?.scrollIntoView({block: 'center', behavior: 'smooth'});
	}

	function roleUrl(info, playerId, text) {
		const url = `admin/roles/${encodeURIComponent(info.role)}/${encodeURIComponent(playerId)}`;
		return text?.trim() ? `${url}?note=${encodeURIComponent(text.trim())}` : url;
	}

	const relative = timestamp => formatDateRelative(dateFromUnix(timestamp));
	const fullDate = timestamp => dateFromUnix(timestamp)?.toLocaleString();
	const asPlayer = p => ({playerId: p.id, name: p.name, playerInfo: {avatar: p.avatar, country: {country: p.country}}});

	function groupRoles(roles) {
		const groups = [];
		for (const r of roles ?? []) {
			let group = groups.find(g => g.name === r.group);
			if (!group) groups.push((group = {name: r.group, roles: []}));
			group.roles.push(r);
		}
		return groups;
	}

	loadRoles();
</script>

{#if !roles && !error}
	<Spinner />
{:else if error}
	<p class="notice"><i class="fas fa-circle-xmark"></i><span>{error}</span></p>
{:else}
	<form class="add-form" on:submit|preventDefault={add}>
		<input
			class="field player"
			type="text"
			bind:this={playerField}
			bind:value={playerInput}
			placeholder="Player ID, alias or profile link"
			aria-label="Player" />
		<Select value={role} options={roleOptions} fontSize={0.85} fontPadding={0.4} on:change={e => (role = e.detail.value)} />
		<input class="field note" type="text" bind:value={note} maxlength="300" placeholder="Note, optional" aria-label="Note" />
		<button class="action primary" type="submit" disabled={busy || !playerInput.trim() || !role}>Add</button>
	</form>

	<div class="groups">
		{#each groups as group (group.name)}
			<section class="group">
				<h3 class="group-title">{group.name}</h3>
				<div class="roles">
					{#each group.roles as info (info.role)}
						<div class="role" class:moderators={!!info.areas?.length}>
							<div class="role-head">
								<span class="role-name">{info.name}</span>
								<span class="count">{formatNumber(info.players.length, 0)}</span>
								<code class="role-id" title="The role as stored on the player">{info.role}</code>
								<button class="link-button" title="Add someone to {info.name}" on:click={() => pickRole(info)}
									><i class="fas fa-plus"></i> Add</button>
							</div>
							{#if info.description}
								<div class="description">{info.description}</div>
							{/if}

							{#if info.players.length}
								<div class="holders">
									{#each info.players as holder (holder.player.id)}
										{@const isRemoving = removing?.role === info.role && removing?.id === holder.player.id}
										{@const player = asPlayer(holder.player)}
										<div class="holder" class:removing={isRemoving}>
											<Avatar {player} cls="is-24x24 clickable" on:click={() => navigate(`/u/${holder.player.id}`)} />
											<div class="holder-info">
												<PlayerNameWithFlag {player} on:click={() => navigate(`/u/${holder.player.id}`)} />
												<div class="since">
													{#if holder.since}
														<span title={fullDate(holder.since)}>since {relative(holder.since)}</span>
														{#if holder.grantedBy}
															by
															<a
																href="/u/{holder.grantedBy.id}"
																on:click|preventDefault={() => navigate(`/u/${holder.grantedBy.id}`)}
																>{holder.grantedBy.name}</a>
														{/if}
														{#if holder.note}
															<span class="note" title={holder.note}>· {holder.note}</span>
														{/if}
													{:else}
														<span
															class="no-history"
															title="The role history doesn't show when they got this role">no history</span>
													{/if}
												</div>
											</div>
											{#if isRemoving}
												<form class="remove-form" on:submit|preventDefault={() => remove(info, holder)}>
													<input
														class="field"
														type="text"
														bind:value={removeNote}
														maxlength="300"
														placeholder="Reason, optional"
														aria-label="Reason" />
													<button class="action danger" type="submit" disabled={busy}>Remove</button>
													<button class="action" type="button" on:click={() => (removing = null)}>Cancel</button>
												</form>
											{:else}
												<button
													class="icon-button"
													title="Remove from {info.name}"
													aria-label="Remove from {info.name}"
													disabled={busy}
													on:click={() => startRemoving(info, holder)}><i class="fas fa-xmark"></i></button>
											{/if}
										</div>
									{/each}
								</div>
							{:else}
								<div class="empty">Nobody yet</div>
							{/if}
						</div>
					{/each}
				</div>
			</section>
		{/each}
	</div>

	<section class="history">
		<div class="history-head">
			<h3 class="group-title">Recent changes</h3>
			<Select
				value={historyRole}
				options={historyOptions}
				fontSize={0.8}
				fontPadding={0.4}
				on:change={e => ((historyRole = e.detail.value), (historyPage = 1))} />
			{#if history}
				<span class="count">{formatNumber(historyTotal, 0)} {historyTotal === 1 ? 'change' : 'changes'}</span>
			{/if}
		</div>

		{#if historyError}
			<p class="notice"><i class="fas fa-circle-xmark"></i><span>{historyError}</span></p>
		{/if}

		{#if !history && historyLoading}
			<Spinner />
		{:else if history}
			<div class="changes" class:loading={historyLoading}>
				{#each history as change (change.id)}
					<div class="change">
						<span class="when" title={fullDate(change.timestamp)}>{relative(change.timestamp)}</span>
						<span class="what">
							{#if change.changer}
								<a href="/u/{change.changer.id}" on:click|preventDefault={() => navigate(`/u/${change.changer.id}`)}
									>{change.changer.name}</a>
							{:else}
								<span class="faded">Someone</span>
							{/if}
							<span class="verb" class:granted={change.type === GRANTED}
								>{change.type === GRANTED ? 'added' : 'removed'}</span>
							<a href="/u/{change.playerId}" on:click|preventDefault={() => navigate(`/u/${change.playerId}`)}
								>{change.player?.name ?? change.playerId}</a>
							{change.type === GRANTED ? 'to' : 'from'}
							<strong>{change.roleName ?? change.role}</strong>
						</span>
						{#if change.note}
							<span class="note" title={change.note}>{change.note}</span>
						{/if}
					</div>
				{:else}
					<div class="empty">No changes yet</div>
				{/each}
			</div>

			{#if historyTotal > historyPerPage}
				<Pager
					totalItems={historyTotal}
					itemsPerPage={historyPerPage}
					itemsPerPageValues={null}
					currentPage={historyPage - 1}
					on:page-changed={e => (historyPage = e.detail.page + 1)} />
			{/if}
		{/if}
	</section>
{/if}

<style>
	.notice {
		display: flex;
		align-items: center;
		gap: 0.6em;
		margin: 0 0 0.6em;
		padding: 0.5em 0.8em;
		border-radius: 8px;
		font-size: 0.9em;
		background-color: rgba(255, 60, 60, 0.08);
	}

	.notice i {
		color: #ff6b6b;
	}

	.add-form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5em;
		margin-bottom: 1em;
	}

	.field {
		padding: 0.4em 0.7em;
		border: 1px solid var(--faded);
		border-radius: 4px;
		background-color: var(--dimmed);
		color: inherit;
		font: inherit;
		font-size: 0.85em;
		outline: none;
	}

	.field:focus {
		background-color: var(--background);
		border-color: rgba(255, 100, 150, 0.5);
	}

	.field.player {
		flex: 1 1 18em;
		min-width: 12em;
	}

	.field.note {
		flex: 1 1 12em;
		min-width: 8em;
	}

	.action {
		padding: 0.4em 0.9em;
		border: none;
		border-radius: 4px;
		background-color: #ffffff1a;
		color: inherit;
		font: inherit;
		font-size: 0.85em;
		font-weight: 600;
		cursor: pointer;
	}

	.action:hover:not(:disabled) {
		background-color: #ffffff2a;
	}

	.action.primary {
		background-color: var(--beatleader-primary, #c11b7a);
		color: white;
	}

	.action.danger {
		background-color: #c0392b;
		color: white;
	}

	.action:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.groups {
		columns: 26em;
		column-gap: 1em;
	}

	.group {
		break-inside: avoid;
		padding-bottom: 1em;
	}

	.group-title {
		margin: 0 0 0.4em;
		font-size: 0.8em;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		opacity: 0.6;
	}

	.roles {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	.role {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		padding: 0.7em;
		border-radius: 10px;
		border-left: 3px solid #5fa8ff;
		background: #ffffff0a;
	}

	.role.moderators {
		border-left-color: #e8c34a;
	}

	.role-head {
		display: flex;
		align-items: center;
		gap: 0.5em;
	}

	.role-name {
		min-width: 0;
		font-weight: 700;
	}

	.count {
		padding: 0 0.45em;
		border-radius: 999px;
		background: #ffffff14;
		font-size: 0.8em;
		color: var(--faded, #999);
	}

	.role-id {
		padding: 0;
		background: none;
		color: inherit;
		font-size: 0.75em;
		opacity: 0.45;
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.link-button {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		flex-shrink: 0;
		margin-left: auto;
		white-space: nowrap;
		padding: 0.15em 0.5em;
		border: none;
		border-radius: 4px;
		background: none;
		color: inherit;
		font: inherit;
		font-size: 0.8em;
		opacity: 0.7;
		cursor: pointer;
	}

	.link-button:hover {
		opacity: 1;
		background: #ffffff14;
	}

	.description {
		font-size: 0.8em;
		opacity: 0.65;
	}

	.holders {
		display: flex;
		flex-direction: column;
	}

	.holder {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5em;
		padding: 0.35em 0.2em;
		border-top: 1px solid var(--row-separator, #ffffff12);
	}

	.holder.removing {
		background: rgba(255, 60, 60, 0.06);
	}

	.holder :global(figure) {
		flex-shrink: 0;
	}

	.holder-info {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		font-weight: 600;
	}

	.since {
		overflow: hidden;
		font-size: 0.75em;
		font-weight: normal;
		color: var(--faded, #999);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.since a {
		color: inherit;
		text-decoration: underline dotted;
	}

	.no-history {
		color: #e8c34a;
	}

	.icon-button {
		border: none;
		background: none;
		color: inherit;
		opacity: 0.5;
		cursor: pointer;
	}

	.icon-button:hover:not(:disabled) {
		opacity: 1;
		color: #ff6b6b;
	}

	.remove-form {
		display: flex;
		align-items: center;
		gap: 0.35em;
		flex: 1 1 100%;
	}

	.remove-form .field {
		flex: 1;
		min-width: 0;
	}

	.empty {
		padding: 0.3em 0;
		font-size: 0.85em;
		color: var(--faded, #999);
	}

	.history {
		margin-top: 1.4em;
	}

	.history-head {
		display: flex;
		align-items: center;
		gap: 0.6em;
		margin-bottom: 0.4em;
	}

	.history-head .group-title {
		margin: 0;
	}

	.changes {
		transition: opacity 200ms;
	}

	.changes.loading {
		opacity: 0.5;
		pointer-events: none;
	}

	.change {
		display: grid;
		grid-template-columns: 8em minmax(0, auto) minmax(0, 1fr);
		align-items: baseline;
		gap: 0.8em;
		padding: 0.4em 0.2em;
		border-bottom: 1px solid var(--row-separator, #ffffff12);
		font-size: 0.9em;
	}

	.when {
		color: var(--faded, #999);
		font-size: 0.9em;
	}

	.verb {
		color: #ff6b6b;
	}

	.verb.granted {
		color: #6bd68a;
	}

	.note {
		overflow: hidden;
		font-size: 0.85em;
		color: var(--faded, #999);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.faded {
		color: var(--faded, #999);
	}

	@media screen and (max-width: 767px) {
		.change {
			grid-template-columns: 1fr;
			gap: 0.2em;
		}
	}
</style>
