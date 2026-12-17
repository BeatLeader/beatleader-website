<script>
	import {createEventDispatcher} from 'svelte';
	import Dialog from '../Common/Dialog.svelte';
	import {restrictionDurations} from '../../utils/moderation';

	const dispatch = createEventDispatcher();

	export let playerId;
	export let playerName = null;
	export let accountStore;

	let reason = '';
	let duration = null;

	$: ready = !!reason.trim() && duration != null;

	function ban() {
		if (!ready) return;

		accountStore.banPlayer(playerId, reason.trim(), duration);
		dispatch('finished');
	}
</script>

<Dialog
	type="confirm"
	title={playerName ? `Ban ${playerName}` : 'Ban player'}
	okButton="Ban"
	okButtonType="danger"
	okButtonDisabled={!ready}
	on:confirm={ban}
	on:cancel={() => dispatch('finished')}>
	<div slot="content" class="ban-form">
		<div class="ban-field">
			<span>For</span>
			<div class="ban-durations">
				{#each restrictionDurations as item}
					<button class="ban-duration" class:active={duration === item.value} on:click={() => (duration = item.value)}
						>{item.label}</button>
				{/each}
			</div>
		</div>

		<label class="ban-field">
			<span>Reason</span>
			<input type="text" bind:value={reason} maxlength="500" placeholder="Shown on the profile and in the log" />
		</label>
	</div>
</Dialog>

<style>
	.ban-form {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		min-width: min(28em, 80vw);
	}

	.ban-field {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
	}

	.ban-field > span {
		font-weight: 600;
	}

	.ban-durations {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3em;
	}

	.ban-duration {
		padding: 0.25em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 999px;
		background: color-mix(in srgb, var(--textColor, white) 5%, transparent);
		color: inherit;
		cursor: pointer;
	}

	.ban-duration.active {
		border-color: var(--beatleader-primary);
		background: color-mix(in srgb, var(--beatleader-primary) 30%, transparent);
	}

	input[type='text'] {
		width: 100%;
		padding: 0.45em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / 30%);
		color: inherit;
		font: inherit;
	}
</style>
