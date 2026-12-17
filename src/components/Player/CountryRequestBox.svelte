<script>
	import Button from '../Common/Button.svelte';
	import Flag from '../Common/Flag.svelte';
	import {reeApi} from '../../utils/reesabers';
	import {errorText} from '../../utils/notify';

	export let editModel;
	export let currentCountry;

	const MAX_MESSAGE = 500;
	const DAY = 60 * 60 * 24;
	const regionNames = new Intl.DisplayNames(['en'], {type: 'region'});

	let state = null;
	let withdrawing = false;
	let error = null;

	function countryName(country) {
		try {
			return regionNames.of(country.toUpperCase()) ?? country;
		} catch {
			return country;
		}
	}

	async function load() {
		try {
			state = await reeApi('GET', 'user/countryrequests');
			error = null;
		} catch (e) {
			error = errorText(e);
		}
	}

	async function withdraw(request) {
		withdrawing = true;
		try {
			await reeApi('DELETE', `user/countryrequest/${request.id}`);
			await load();
		} catch (e) {
			error = errorText(e);
		} finally {
			withdrawing = false;
		}
	}

	function inDays(timestamp) {
		const days = Math.max(1, Math.ceil((timestamp - Date.now() / 1000) / DAY));
		return `${days} day${days == 1 ? '' : 's'}`;
	}

	$: picked = editModel?.data?.country?.toUpperCase() ?? '';
	$: changing = picked.length > 0 && picked !== (currentCountry ?? '').toUpperCase();
	$: openRequest = state?.requests?.find(r => r.status == 'pending' || r.status == 'manual');
	$: recentDecision = !openRequest
		? state?.requests?.find(r => r.status == 'rejected' && r.resolvedTimeset > Date.now() / 1000 - 14 * DAY)
		: null;

	load();
</script>

{#if openRequest}
	<div class="country-request">
		<span>
			Your request to move to <Flag country={openRequest.newCountry} />
			{countryName(openRequest.newCountry)} is waiting for a review.
		</span>
		<Button
			label="Withdraw"
			type="text"
			noMargin={true}
			loading={withdrawing}
			disabled={withdrawing}
			on:click={() => withdraw(openRequest)} />
	</div>
{:else if recentDecision}
	<div class="country-request declined">
		<span>
			Your request to move to <Flag country={recentDecision.newCountry} />
			{countryName(recentDecision.newCountry)} was declined{recentDecision.resolution ? `: ${recentDecision.resolution}` : '.'}
		</span>
	</div>
{/if}

{#if changing && !openRequest}
	<div class="country-request">
		{#if !state && !error}
			<span class="faded">Checking country change requests...</span>
		{:else if state?.blocked}
			<span class="warning">{state.blocked}</span>
		{:else if state?.nextRequestAt}
			<span class="warning">You can request a country change in {inDays(state.nextRequestAt)}.</span>
		{:else}
			<span>
				Country changes are reviewed. Saving the profile sends a request to move to <Flag country={picked} />
				{countryName(picked)}; most are decided within minutes. Make sure you picked the right one: you can change it only every 30
				days.
			</span>
			<textarea
				rows="2"
				maxlength={MAX_MESSAGE}
				placeholder="Why are you changing it? For example: moved, picked a wrong one... (optional)"
				bind:value={editModel.data.countryMessage}></textarea>
		{/if}
	</div>
{/if}

{#if error}
	<span class="warning">{error}</span>
{/if}

<style>
	.country-request {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4em 0.8em;
		margin: 0.4em 0;
		padding: 0.5em 0.7em;
		border-radius: 8px;
		background-color: rgba(0, 0, 0, 0.6);
		color: #fff;
		font-size: 0.9em;
	}

	.country-request.declined {
		border-left: 3px solid #ff6b6b;
	}

	.country-request textarea {
		flex: 1 1 100%;
		box-sizing: border-box;
		padding: 0.4em 0.6em;
		border: 1px solid var(--faded);
		border-radius: 6px;
		background-color: var(--dimmed);
		color: inherit;
		font: inherit;
		resize: vertical;
	}

	.warning {
		color: #e8c34a;
	}

	.faded {
		opacity: 0.6;
	}
</style>
