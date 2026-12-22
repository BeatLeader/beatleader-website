<script>
	import {navigate} from 'svelte-routing';
	import {pageFade} from '../utils/view-transition';
	import ssrConfig from '../ssr-config';
	import createAccountStore from '../stores/beatleader/account';
	import {
		loadModerationInfo,
		hasPermission,
		AREA_PRESETS,
		AREA_CLANS,
		PERMISSION_ALIAS_REQUESTS,
		PERMISSION_COUNTRY_REQUESTS,
		PERMISSION_FAILED_SCORES,
		PERMISSION_NAME_HISTORY_REMOVALS,
		PERMISSION_PASSWORD_RESETS,
		PERMISSION_PROFILE_FLAGS,
		PERMISSION_PROFILE_REVIEWS,
		PERMISSION_SCORE_DELETIONS,
	} from '../utils/moderation';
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
	import CountryRequests from '../components/Admin/CountryRequests.svelte';
	import AliasRequests from '../components/Admin/AliasRequests.svelte';
	import ProfileReviews from '../components/Admin/ProfileReviews.svelte';
	import ScoreDeletions from '../components/Admin/ScoreDeletions.svelte';
	import FailedScores from '../components/Admin/FailedScores.svelte';
	import ProfileFlags from '../components/Admin/ProfileFlags.svelte';
	import PasswordResets from '../components/Admin/PasswordResets.svelte';
	import NameHistoryRemovals from '../components/Admin/NameHistoryRemovals.svelte';
	import StaffRoles from '../components/Admin/StaffRoles.svelte';
	import ModerationDeletedClans from '../components/Moderation/ModerationDeletedClans.svelte';

	export let tab = '';
	export let anticheat = false;

	document.body.classList.remove('slim');

	const account = createAccountStore();

	let info = null;
	let error = null;

	$: $account?.id, load();
	$: title = anticheat ? 'Anti-Cheat' : 'Moderation';
	$: tabs = info ? buildTabs(info, anticheat) : [];
	$: current = tabs.find(t => t.id === tab) ?? tabs[0];

	function buildTabs(info, anticheat) {
		const myAreas = info.myAreas ?? [];
		const can = permission => hasPermission(info, permission);
		const mod = (id, label, iconFa, panel) => ({id, label, iconFa, panel, props: {info}});
		const tool = (id, label, iconFa, panel) => ({id, label, iconFa, panel, props: {}});

		if (anticheat) {
			return [
				can(PERMISSION_SCORE_DELETIONS) && tool('scoredeletions', 'Score deletions', 'fas fa-trash-alt', ScoreDeletions),
				can(PERMISSION_FAILED_SCORES) && tool('failedscores', 'Failed scores', 'fa fa-file-excel', FailedScores),
				can(PERMISSION_PROFILE_FLAGS) && tool('profileflags', 'Profile flags', 'fas fa-user-secret', ProfileFlags),
			].filter(Boolean);
		}

		const reports = info.reportTargets.some(t => myAreas.includes(t.area));
		const restrictions = info.restrictionTypes.some(t => myAreas.includes(t.area));
		const presets = myAreas.includes(AREA_PRESETS);
		const clans = myAreas.includes(AREA_CLANS);

		return [
			reports && mod('reports', 'Reports', 'fas fa-flag', ModerationReports),
			presets && mod('comments', 'Comments', 'fas fa-comments', ModerationComments),
			presets && mod('hidden', 'Hidden presets', 'fas fa-eye-slash', ModerationHiddenPresets),
			presets && mod('emotes', 'Emotes', 'far fa-face-smile', ModerationEmotes),
			clans && tool('deletedclans', 'Deleted clans', 'fas fa-trash-arrow-up', ModerationDeletedClans),
			can(PERMISSION_COUNTRY_REQUESTS) && tool('countries', 'Country requests', 'fas fa-earth-europe', CountryRequests),
			can(PERMISSION_ALIAS_REQUESTS) && tool('aliases', 'Alias requests', 'fas fa-at', AliasRequests),
			can(PERMISSION_PROFILE_REVIEWS) && tool('profilereviews', 'Profile reviews', 'fas fa-id-card', ProfileReviews),
			can(PERMISSION_PASSWORD_RESETS) && tool('passwordresets', 'Password resets', 'fas fa-key', PasswordResets),
			can(PERMISSION_NAME_HISTORY_REMOVALS) && tool('namehistory', 'Name history removals', 'fas fa-eraser', NameHistoryRemovals),
			restrictions && mod('restrictions', 'Restrictions', 'fas fa-user-lock', ModerationRestrictions),
			(myAreas.length || info.myPermissions?.length || info.head || info.admin) &&
				mod('moderators', 'Moderators', 'fas fa-user-shield', ModerationModerators),
			info.manageableRoles?.length && tool('roles', 'Roles', 'fas fa-user-tie', StaffRoles),
			info.logAreas?.length && mod('log', 'Log', 'fas fa-clipboard-list', ModerationLog),
		].filter(Boolean);
	}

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
	<title>{title} / {ssrConfig.name}</title>
</svelte:head>

<section class="moderation-page" transition:pageFade|global>
	<h1 class="mod-title">{title}</h1>

	{#if !info && !error}
		<div class="mod-message"><Spinner /></div>
	{:else if error}
		<div class="mod-message">{error}</div>
	{:else if !tabs.length}
		<div class="mod-message">Only {anticheat ? 'anti-cheat staff' : 'moderators'} can see this page.</div>
	{:else}
		<Switcher values={tabs} value={current} on:change={e => navigate(`/${anticheat ? 'anticheat' : 'moderation'}/${e.detail.id}`)} />
		<div class="mod-box content-box">
			{#key current.id}
				<svelte:component this={current.panel} {...current.props} />
			{/key}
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

	:global(:where(.moderation-page) input[type='text']) {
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
