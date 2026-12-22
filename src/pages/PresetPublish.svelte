<script>
	import {navigate} from 'svelte-routing';
	import {fade} from 'svelte/transition';
	import ssrConfig from '../ssr-config';
	import createAccountStore from '../stores/beatleader/account';
	import Spinner from '../components/Common/Spinner.svelte';
	import PresetEditor from '../components/Presets/PresetEditor.svelte';
	import InstallPath from '../components/Presets/InstallPath.svelte';
	import {presetsListUrl} from '../utils/reesabers';

	document.body.classList.remove('slim');

	const account = createAccountStore();
	const listUrl = presetsListUrl();
</script>

<svelte:head>
	<title>Publish a preset / {ssrConfig.name}</title>
</svelte:head>

<section class="publish-page" transition:fade|global>
	<a class="publish-back" href={listUrl} on:click|preventDefault={() => navigate(listUrl)}
		><i class="fas fa-arrow-left"></i> All presets</a>
	<h1 class="publish-title">Publish a ReeSabers preset</h1>
	<p class="publish-intro">
		Save your preset in ReeSabers, then find the .reesaber file in <InstallPath /><br />
		Add screenshots or a short video so people can see it before downloading.
	</p>

	{#if $account?.loading}
		<div class="publish-message"><Spinner /></div>
	{:else if $account?.id}
		<PresetEditor />
	{:else}
		<div class="publish-message">
			<a href="/signin" on:click|preventDefault={() => navigate('/signin')}>Log in</a>&nbsp;to publish presets.
		</div>
	{/if}
</section>

<style>
	.publish-page {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		max-width: 50em;
		margin: 0 auto;
		padding: 0.5em 10px 2em;
	}

	.publish-back {
		align-self: flex-start;
		opacity: 0.75;
	}

	.publish-title {
		margin: 0;
		font-size: 1.6em;
		font-weight: 700;
		text-transform: none;
	}

	.publish-intro {
		margin: 0;
		opacity: 0.8;
	}

	.publish-message {
		display: flex;
		justify-content: center;
		padding: 3em 1em;
	}
</style>
