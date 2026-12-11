<script>
	import {errorText, useNotify} from '../../utils/notify';
	import {reeApi} from '../../utils/reesabers';

	export let presetId;
	export let upvotes = 0;
	export let downvotes = 0;
	export let myVote = 0;
	export let blockedReason = null;

	const notify = useNotify();

	const BUTTONS = [
		{value: 1, cls: 'up', icon: 'fas fa-thumbs-up', label: 'Upvote', takeBack: 'Take the upvote back'},
		{value: -1, cls: 'down', icon: 'fas fa-thumbs-down', label: 'Downvote', takeBack: 'Take the downvote back'},
	];

	let pending = false;

	$: total = upvotes + downvotes;
	$: upShare = total ? (upvotes / total) * 100 : 0;

	async function vote(value) {
		if (blockedReason || pending) return;

		const next = myVote === value ? 0 : value;
		const previous = {upvotes, downvotes, myVote};

		upvotes += (next === 1 ? 1 : 0) - (myVote === 1 ? 1 : 0);
		downvotes += (next === -1 ? 1 : 0) - (myVote === -1 ? 1 : 0);
		myVote = next;

		pending = true;
		try {
			({upvotes, downvotes, myVote} = await reeApi('POST', `reepreset/${presetId}/vote?value=${next}`));
		} catch (e) {
			({upvotes, downvotes, myVote} = previous);
			notify(errorText(e, 'Failed to vote'));
		} finally {
			pending = false;
		}
	}
</script>

<div class="preset-votes">
	<div class="vote-buttons">
		{#each BUTTONS as option}
			<button
				class="vote-button {option.cls}"
				class:active={myVote === option.value}
				disabled={!!blockedReason}
				title={blockedReason ?? (myVote === option.value ? option.takeBack : option.label)}
				aria-pressed={myVote === option.value}
				on:click={() => vote(option.value)}>
				<i class={option.icon}></i>
				<span>{option.value === 1 ? upvotes : downvotes}</span>
			</button>
		{/each}
	</div>
	<div class="vote-ratio" class:empty={!total} title={total ? `${Math.round(upShare)}% upvoted` : 'No votes yet'}>
		<div class="vote-ratio-up" style:width="{upShare}%"></div>
	</div>
</div>

<style>
	.preset-votes {
		display: flex;
		flex-direction: column;
		gap: 0.35em;
		width: fit-content;
	}

	.vote-buttons {
		display: flex;
		gap: 0.4em;
	}

	.vote-button {
		display: inline-flex;
		align-items: center;
		gap: 0.45em;
		min-width: 4.2em;
		padding: 0.35em 0.75em;
		border: 2px solid color-mix(in srgb, var(--textColor, white) 18%, transparent);
		border-radius: 10px;
		background: linear-gradient(
			rgb(26 26 26 / calc(65% * var(--presets-shade, 1))),
			rgb(16 16 16 / calc(79% * var(--presets-shade, 1)))
		);
		color: aliceblue;
		font-family: inherit;
		font-size: 1em;
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color 0.15s,
			background-color 0.15s,
			transform 0.1s;
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.vote-button:not(:disabled):hover {
		border-color: color-mix(in srgb, var(--textColor, white) 40%, transparent);
	}

	.vote-button:not(:disabled):active {
		transform: scale(0.95);
	}

	.vote-button:disabled {
		cursor: default;
	}

	.vote-button.up.active {
		border-color: #3fb950;
		background: color-mix(in srgb, #3fb950 22%, rgb(16 16 16 / calc(79% * var(--presets-shade, 1))));
	}

	.vote-button.down.active {
		border-color: #f85149;
		background: color-mix(in srgb, #f85149 22%, rgb(16 16 16 / calc(79% * var(--presets-shade, 1))));
	}

	.vote-ratio {
		height: 4px;
		border-radius: 2px;
		overflow: hidden;
		background: #f85149;
	}

	.vote-ratio.empty {
		background: color-mix(in srgb, var(--textColor, white) 12%, transparent);
	}

	.vote-ratio-up {
		height: 100%;
		background: #3fb950;
	}
</style>
