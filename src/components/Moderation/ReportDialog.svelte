<script>
	import {createEventDispatcher} from 'svelte';
	import {errorText, useNotify} from '../../utils/notify';
	import {reeApi} from '../../utils/reesabers';
	import {loadModerationInfo} from '../../utils/moderation';
	import Dialog from '../Common/Dialog.svelte';
	import Spinner from '../Common/Spinner.svelte';

	export let targetType;
	export let targetId;
	export let targetName = '';

	const dispatch = createEventDispatcher();

	function portal(node) {
		document.body.appendChild(node);
		return {destroy: () => node.remove()};
	}

	const notify = useNotify();

	let reasons = null;
	let reason = null;
	let details = '';
	let busy = false;
	let error = null;

	loadModerationInfo()
		.then(info => {
			reasons = info.reportTargets.find(t => t.type === targetType)?.reasons ?? [];
			reason = reasons[0]?.reason ?? null;
		})
		.catch(e => (error = errorText(e)));

	$: other = reason === 0;
	$: ready = reason != null && !busy && (!other || details.trim().length > 0);

	async function send() {
		busy = true;
		try {
			await reeApi('POST', 'moderation/reports', {targetType, targetId: `${targetId}`, reason, details: details.trim() || null});
			notify('Thanks, moderators will take a look', 'success');
			dispatch('done');
		} catch (e) {
			error = errorText(e);
			busy = false;
		}
	}
</script>

<div use:portal>
	<Dialog
		type="confirm"
		title={targetName ? `Report ${targetName}` : 'Report'}
		okButton={busy ? 'Sending...' : 'Report'}
		okButtonType="danger"
		okButtonDisabled={!ready}
		on:confirm={send}
		on:cancel={() => dispatch('cancel')}>
		<div slot="content" class="report-form">
			{#if reasons == null && !error}
				<Spinner />
			{:else if reasons}
				<div class="report-reasons">
					{#each reasons as item}
						<label class="report-reason">
							<input type="radio" name="report-reason" value={item.reason} bind:group={reason} />
							{item.name}
						</label>
					{/each}
				</div>
				<textarea
					bind:value={details}
					maxlength="1000"
					rows="3"
					placeholder={other ? "What's wrong with it?" : 'Anything moderators should know (optional)'}></textarea>
				<small class="report-note">Only moderators see reports. Reporting again updates your report.</small>
			{/if}
			{#if error}
				<div class="report-error">{error}</div>
			{/if}
		</div>
	</Dialog>
</div>

<style>
	.report-form {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
		min-width: min(26em, 80vw);
	}

	.report-reasons {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
	}

	.report-reason {
		display: flex;
		align-items: center;
		gap: 0.5em;
		cursor: pointer;
	}

	textarea {
		width: 100%;
		padding: 0.5em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
		color: inherit;
		font: inherit;
		resize: vertical;
	}

	.report-note {
		opacity: 0.6;
	}

	.report-error {
		color: #ff6b6b;
	}
</style>
