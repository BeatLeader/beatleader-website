<script>
	import {navigate} from 'svelte-routing';
	import {fade} from 'svelte/transition';
	import ssrConfig from '../ssr-config';
	import createAccountStore from '../stores/beatleader/account';
	import {loadModerationInfo} from '../utils/moderation';
	import {errorText} from '../utils/notify';
	import Switcher from '../components/Common/Switcher.svelte';
	import Spinner from '../components/Common/Spinner.svelte';
	import ModerationReports from '../components/Moderation/ModerationReports.svelte';
	import ModerationHiddenPresets from '../components/Moderation/ModerationHiddenPresets.svelte';
	import ModerationRestrictions from '../components/Moderation/ModerationRestrictions.svelte';
	import ModerationModerators from '../components/Moderation/ModerationModerators.svelte';
	import ModerationLog from '../components/Moderation/ModerationLog.svelte';
	import ModerationEmotes from '../components/Moderation/ModerationEmotes.svelte';
	import ModerationComments from '../components/Moderation/ModerationComments.svelte';

	export let tab = '';

	const PRESETS_AREA = 1;

	document.body.classList.remove('slim');

	const account = createAccountStore();

	let info = null;
	let error = null;

	$: $account?.id, load();
	$: presetsModerator = !!info?.myAreas.includes(PRESETS_AREA);
	$: tabs = [
		{id: 'reports', label: 'Reports', iconFa: 'fas fa-flag', panel: ModerationReports},
		presetsModerator && {id: 'comments', label: 'Comments', iconFa: 'fas fa-comments', panel: ModerationComments},
		presetsModerator && {id: 'hidden', label: 'Hidden presets', iconFa: 'fas fa-eye-slash', panel: ModerationHiddenPresets},
		presetsModerator && {id: 'emotes', label: 'Emotes', iconFa: 'far fa-face-smile', panel: ModerationEmotes},
		{id: 'restrictions', label: 'Restrictions', iconFa: 'fas fa-user-lock', panel: ModerationRestrictions},
		{id: 'moderators', label: 'Moderators', iconFa: 'fas fa-user-shield', panel: ModerationModerators},
		{id: 'log', label: 'Log', iconFa: 'fas fa-clipboard-list', panel: ModerationLog},
	].filter(Boolean);
	$: current = tabs.find(t => t.id === tab) ?? tabs[0];

	async function load() {
		try {
			info = await loadModerationInfo(true);
			error = null;
		} catch (e) {
			error = errorText(e);
		}
	}
</script>

<svelte:head>
	<title>Moderation / {ssrConfig.name}</title>
</svelte:head>

<section class="moderation-page" transition:fade|global>
	<h1 class="mod-title">Moderation</h1>

	{#if !info && !error}
		<div class="mod-message"><Spinner /></div>
	{:else if error}
		<div class="mod-message">{error}</div>
	{:else if !info.myAreas.length}
		<div class="mod-message">Only moderators can see this page.</div>
	{:else}
		<Switcher values={tabs} value={current} on:change={e => navigate(`/moderation/${e.detail.id}`)} />
		<div class="mod-box content-box">
			<svelte:component this={current.panel} {info} />
		</div>
	{/if}
</section>

<style>
	.moderation-page {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		box-sizing: border-box;
		width: 100%;
		max-width: 75em;
		margin: 0 auto;
		padding: 0.5em 10px 2em;
	}

	.mod-title {
		margin: 0;
		font-size: 1.6em;
		font-weight: 700;
		text-transform: none;
	}

	.mod-box {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
		padding: 0.8em;
		border-radius: 12px;
		background: var(--foreground);
		box-shadow: 0 2px 10px rgb(0 0 0 / 33%);
	}

	.moderation-page :global(.mod-message) {
		display: flex;
		justify-content: center;
		padding: 3em 1em;
		opacity: 0.8;
	}

	.moderation-page :global(.mod-toolbar) {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35em;
	}

	.moderation-page :global(.mod-toolbar-end) {
		margin-left: auto;
	}

	.moderation-page :global(.mod-count) {
		margin-left: 0.5em;
		opacity: 0.6;
		font-size: 0.9em;
	}

	.moderation-page :global(.mod-chip) {
		padding: 0.25em 0.8em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 999px;
		background: color-mix(in srgb, var(--textColor, white) 5%, transparent);
		color: inherit;
		cursor: pointer;
	}

	.moderation-page :global(.mod-chip.active) {
		border-color: var(--beatleader-primary);
		background: color-mix(in srgb, var(--beatleader-primary) 30%, transparent);
	}

	.moderation-page :global(.mod-list) {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
	}

	.moderation-page :global(.mod-button) {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.3em 0.8em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: none;
		color: inherit;
		font-family: inherit;
		white-space: nowrap;
		cursor: pointer;
	}

	.moderation-page :global(.mod-button i) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.moderation-page :global(.mod-button:hover:not(:disabled)) {
		background: color-mix(in srgb, var(--textColor, white) 10%, transparent);
	}

	.moderation-page :global(.mod-button.primary) {
		border-color: transparent;
		background: var(--beatleader-primary);
		color: #fff;
	}

	.moderation-page :global(.mod-button.danger:hover:not(:disabled)) {
		border-color: #c0392b;
		background: #c0392b40;
	}

	.moderation-page :global(.mod-button:disabled) {
		opacity: 0.5;
		cursor: default;
	}

	.moderation-page :global(.mod-badge) {
		margin-left: 0.3em;
		padding: 0.05em 0.45em;
		border-radius: 4px;
		background: #c0392b;
		font-size: 0.75em;
		font-weight: 600;
		vertical-align: middle;
	}

	.moderation-page :global(.mod-faded) {
		opacity: 0.55;
	}

	.moderation-page :global(.mod-nowrap) {
		white-space: nowrap;
	}

	.moderation-page :global(.mod-table-box) {
		overflow-x: auto;
	}

	.moderation-page :global(.mod-table) {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9em;
	}

	.moderation-page :global(.mod-table th),
	.moderation-page :global(.mod-table td) {
		padding: 0.4em 0.6em;
		border-bottom: 1px solid color-mix(in srgb, var(--textColor, white) 8%, transparent);
		text-align: left;
		vertical-align: middle;
	}

	.moderation-page :global(input[type='text']) {
		padding: 0.4em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
		color: inherit;
		font: inherit;
	}

	@media screen and (max-width: 767px) {
		.moderation-page {
			padding-inline: 0;
		}

		.mod-box {
			border-radius: 0;
		}
	}
</style>
