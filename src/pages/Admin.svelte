<script>
	import {navigate} from 'svelte-routing';
	import {createEventDispatcher} from 'svelte';
	import {fade, fly} from 'svelte/transition';
	import createAccountStore from '../stores/beatleader/account';
	import {debounce} from '../utils/debounce';
	import ContentBox from '../components/Common/ContentBox.svelte';
	import Switcher from '../components/Common/Switcher.svelte';
	import AliasRequests from '../components/Admin/AliasRequests.svelte';
	import CountryRequests from '../components/Admin/CountryRequests.svelte';
	import FailedScores from '../components/Admin/FailedScores.svelte';
	import ReeSabersFiles from '../components/Admin/ReeSabersFiles.svelte';
	import ProfileReviews from '../components/Admin/ProfileReviews.svelte';
	import ProfileFlags from '../components/Admin/ProfileFlags.svelte';
	import PasswordResets from '../components/Admin/PasswordResets.svelte';
	import ScoreDeletions from '../components/Admin/ScoreDeletions.svelte';
	import NameHistoryRemovals from '../components/Admin/NameHistoryRemovals.svelte';
	import StaffRoles from '../components/Admin/StaffRoles.svelte';

	export let location;
	export let initialType;

	document.body.classList.remove('slim');

	let type;

	function getCurrentType(initialType) {
		type = initialType?.length ? initialType : 'failedScores';
		sortValue = sortValues.find(v => v.id == type);
	}

	let sortValues1 = [
		{id: 'failedScores', label: 'Failed scores', title: 'Sort by PP', iconFa: 'fa fa-file-excel'},
		{id: 'aliasRequests', label: 'Alias requests', title: 'Sort by accuracy clans with 3 players or more', iconFa: 'fa fa-user'},
		{
			id: 'countryRequests',
			label: 'Country requests',
			title: 'Country change requests and earlier changes, reviewed by Claude',
			iconFa: 'fa fa-flag',
		},
		{id: 'reeSabers', label: 'ReeSabers files', title: 'Manage ReeSabers release and beta builds', iconFa: 'fas fa-file-zipper'},
		{
			id: 'profileReviews',
			label: 'Profile reviews',
			title: 'Name, avatar and cover changes reviewed by Claude',
			iconFa: 'fas fa-user-shield',
		},
		{id: 'profileFlags', label: 'Profile flags', title: 'Proxy sign-ups, sign-up bursts and shared IPs', iconFa: 'fas fa-user-secret'},
		{
			id: 'passwordResets',
			label: 'Password resets',
			title: 'Requests to the staff from the password reset and the log of resets',
			iconFa: 'fas fa-key',
		},
		{
			id: 'scoreDeletions',
			label: 'Score deletions',
			title: 'Scores marked for deletion and the deleted ones',
			iconFa: 'fas fa-trash-alt',
		},
		{
			id: 'nameHistoryRemovals',
			label: 'Name history removals',
			title: 'Player requests to remove a change from their name history, reviewed by Claude',
			iconFa: 'fas fa-eraser',
		},
		{id: 'roles', label: 'Roles', title: 'Moderator and staff roles: who holds them and their history', iconFa: 'fas fa-user-tie'},
	];
	let sortValues = sortValues1;
	let sortValue = sortValues[0];

	function onSortChange(event) {
		type = event?.detail?.id;
		sortValue = sortValues.find(v => v.id == type);
	}

	$: getCurrentType(initialType);
</script>

<section class="align-content">
	<article class="page-content" transition:fade|global>
		<Switcher values={sortValues} value={sortValue} on:change={onSortChange} />
		<ContentBox>
			{#if type == 'failedScores'}
				<FailedScores />
			{:else if type == 'aliasRequests'}
				<AliasRequests />
			{:else if type == 'countryRequests'}
				<CountryRequests />
			{:else if type == 'reeSabers'}
				<ReeSabersFiles />
			{:else if type == 'profileReviews'}
				<ProfileReviews />
			{:else if type == 'profileFlags'}
				<ProfileFlags />
			{:else if type == 'passwordResets'}
				<PasswordResets />
			{:else if type == 'scoreDeletions'}
				<ScoreDeletions />
			{:else if type == 'nameHistoryRemovals'}
				<NameHistoryRemovals />
			{:else if type == 'roles'}
				<StaffRoles />
			{/if}
		</ContentBox>
	</article>
</section>
