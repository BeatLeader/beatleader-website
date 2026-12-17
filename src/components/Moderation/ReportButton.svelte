<script>
	import createAccountStore from '../../stores/beatleader/account';
	import Button from '../Common/Button.svelte';
	import ReportDialog from './ReportDialog.svelte';

	export let targetType;
	export let targetId;
	export let targetName = '';
	export let ownerId = null;
	export let label = null;
	export let type = 'default';
	export let noMargin = true;
	export let cls = '';
	export let animated = true;

	const account = createAccountStore();

	let reporting = false;

	$: shown = !!$account?.id && targetId != null && targetId !== '' && (!ownerId || ownerId !== $account.id);
</script>

{#if shown}
	<Button
		iconFa="fas fa-flag"
		title="Report to moderators"
		{label}
		{type}
		{noMargin}
		{cls}
		{animated}
		on:click={() => (reporting = true)} />
{/if}
{#if reporting}
	<ReportDialog {targetType} {targetId} {targetName} on:done={() => (reporting = false)} on:cancel={() => (reporting = false)} />
{/if}
