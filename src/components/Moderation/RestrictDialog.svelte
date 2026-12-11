<script>
	import {createEventDispatcher} from 'svelte';
	import {errorText, useNotify} from '../../utils/notify';
	import {reeApi} from '../../utils/reesabers';
	import {loadModerationInfo, restrictionDurations, findPlayer} from '../../utils/moderation';
	import Dialog from '../Common/Dialog.svelte';
	import Spinner from '../Common/Spinner.svelte';

	export let player = null;
	export let types = [];
	export let reportId = null;

	const dispatch = createEventDispatcher();

	function portal(node) {
		document.body.appendChild(node);
		return {destroy: () => node.remove()};
	}

	const notify = useNotify();

	let available = null;
	let selected = new Set(types);
	let duration = restrictionDurations[1].value;
	let reason = '';
	let playerInput = '';
	let busy = false;
	let error = null;

	loadModerationInfo()
		.then(info => (available = info.restrictionTypes.filter(t => info.myAreas.includes(t.area))))
		.catch(e => (error = errorText(e)));

	$: ready = !busy && selected.size > 0 && (player || playerInput.trim());

	function toggle(type) {
		selected.has(type) ? selected.delete(type) : selected.add(type);
		selected = selected;
	}

	async function apply() {
		busy = true;
		error = null;
		try {
			const target = player ?? (await findPlayer(playerInput));
			if (!target) throw new Error('No such player');
			const made = [];
			for (const type of selected) {
				const body = {playerId: target.id, type, reason: reason.trim() || null, duration, reportId};
				made.push(await reeApi('POST', 'moderation/restrictions', body));
			}
			notify(`${target.name ?? 'The player'} is restricted`, 'success');
			dispatch('done', made);
		} catch (e) {
			error = errorText(e);
			busy = false;
		}
	}
</script>

<div use:portal>
	<Dialog
		type="confirm"
		title={player ? `Restrict ${player.name}` : 'Restrict a player'}
		okButton={busy ? 'Restricting...' : 'Restrict'}
		okButtonType="danger"
		okButtonDisabled={!ready}
		on:confirm={apply}
		on:cancel={() => dispatch('cancel')}>
		<div slot="content" class="restrict-form">
			{#if available == null && !error}
				<Spinner />
			{:else if available}
				{#if !player}
					<label class="restrict-field">
						<span>Player</span>
						<input type="text" bind:value={playerInput} placeholder="ID, alias or profile link" />
					</label>
				{/if}

				<div class="restrict-field">
					<span>Can't</span>
					{#each available as type}
						<label class="restrict-option" title={type.description}>
							<input type="checkbox" checked={selected.has(type.type)} on:change={() => toggle(type.type)} />
							{type.name}
							<small>{type.description}</small>
						</label>
					{/each}
				</div>

				<div class="restrict-field">
					<span>For</span>
					<div class="restrict-durations">
						{#each restrictionDurations as item}
							<button
								class="restrict-duration"
								class:active={duration === item.value}
								on:click={() => (duration = item.value)}>{item.label}</button>
						{/each}
					</div>
				</div>

				<label class="restrict-field">
					<span>Reason</span>
					<input type="text" bind:value={reason} maxlength="500" placeholder="Shown to the player and in the log" />
				</label>
			{/if}
			{#if error}
				<div class="restrict-error">{error}</div>
			{/if}
		</div>
	</Dialog>
</div>

<style>
	.restrict-form {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		min-width: min(28em, 80vw);
	}

	.restrict-field {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
	}

	.restrict-field > span {
		font-weight: 600;
	}

	.restrict-option {
		display: flex;
		align-items: baseline;
		gap: 0.5em;
		cursor: pointer;
	}

	.restrict-option small {
		opacity: 0.6;
	}

	.restrict-durations {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3em;
	}

	.restrict-duration {
		padding: 0.25em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 999px;
		background: color-mix(in srgb, var(--textColor, white) 5%, transparent);
		color: inherit;
		cursor: pointer;
	}

	.restrict-duration.active {
		border-color: var(--beatleader-primary);
		background: color-mix(in srgb, var(--beatleader-primary) 30%, transparent);
	}

	input[type='text'] {
		width: 100%;
		padding: 0.45em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
		color: inherit;
		font: inherit;
	}

	.restrict-error {
		color: #ff6b6b;
	}
</style>
