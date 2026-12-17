<script>
	import createAccountStore from '../../stores/beatleader/account';
	import Button from '../Common/Button.svelte';
	import {reeApi} from '../../utils/reesabers';
	import {errorText, useNotify} from '../../utils/notify';
	import {AREA_MAPS, moderationInfo, loadModerationPermissions, moderatesArea} from '../../utils/moderation';

	export let song;

	const COVER = 1 << 1;
	const MODERATED = 1 << 6;

	const account = createAccountStore();
	const notify = useNotify();

	let saving = false;

	async function toggle() {
		const value = !moderated;
		saving = true;
		try {
			await reeApi('POST', `moderation/map/${encodeURIComponent(song.id)}/explicit?value=${value}`);
			song.explicity = value ? explicity | COVER | MODERATED : explicity & ~(COVER | MODERATED);
			notify(value ? 'Cover marked explicit, it shows blurred from the next load' : 'Explicit mark taken off', 'success');
		} catch (e) {
			notify(errorText(e));
		} finally {
			saving = false;
		}
	}

	$: loadModerationPermissions($account?.player?.playerInfo?.role);
	$: explicity = song?.explicity ?? 0;
	$: moderated = (explicity & MODERATED) !== 0;
	$: shown = moderatesArea($moderationInfo, AREA_MAPS) && !!song?.id && (moderated || (explicity & COVER) === 0);
</script>

{#if shown}
	<Button
		iconFa={moderated ? 'fas fa-eye' : 'fas fa-eye-slash'}
		title={moderated ? 'Take off the explicit cover mark (moderators)' : 'Mark the cover explicit, it shows blurred (moderators)'}
		type="default"
		noMargin={true}
		disabled={saving}
		on:click={toggle} />
{/if}
