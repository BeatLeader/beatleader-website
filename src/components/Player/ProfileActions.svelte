<script>
	import {fly} from 'svelte/transition';
	import createAccountStore from '../../stores/beatleader/account';
	import Button from '../Common/Button.svelte';
	import Popover from '../Common/Popover.svelte';
	import Dialog from '../Common/Dialog.svelte';
	import ReportButton from '../Moderation/ReportButton.svelte';
	import RestrictDialog from '../Moderation/RestrictDialog.svelte';
	import BanForm from './BanForm.svelte';
	import BotStatusForm from './BotStatusForm.svelte';
	import {
		TARGET_PLAYER,
		PERMISSION_BANS,
		isModeratorRole,
		moderationInfo,
		loadModerationPermissions,
		hasPermission,
		isModerationStaff,
	} from '../../utils/moderation';

	export let playerId;
	export let name = null;
	export let playerInfo = null;

	const account = createAccountStore();

	function portal(node) {
		document.body.appendChild(node);
		return {destroy: () => node.remove()};
	}

	let menuButton;
	let menuPanel;
	let menuOpen = false;
	let dialog = null;

	function choose(id) {
		menuOpen = false;
		dialog = id;
	}

	function onWindowClick(e) {
		if (menuOpen && !menuButton?.contains(e.target) && !menuPanel?.contains(e.target)) menuOpen = false;
	}

	function onBotStatusFinished(e) {
		dialog = null;
		if (e?.detail?.botInfo && playerInfo) playerInfo.botInfo = e.detail.botInfo;
	}

	function unban() {
		dialog = null;
		account.unbanPlayer(playerId);
	}

	$: loadModerationPermissions($account?.player?.playerInfo?.role);
	$: role = $account?.player?.role;
	$: isOther = !!$account?.id && !!playerId && $account.id != playerId;
	$: isAdmin = !!role?.includes('admin');
	$: canBan =
		isOther && (isAdmin || (hasPermission($moderationInfo, PERMISSION_BANS) && !isModerationStaff($moderationInfo, playerInfo?.role)));
	$: ban = playerInfo?.banned ? playerInfo.banDescription : null;
	$: selfSuspended = !!ban && ban.playerId == ban.bannedBy;
	$: actions = [
		isOther &&
			isModeratorRole(role) && {
				id: 'restrict',
				label: 'Restrict',
				iconFa: 'fas fa-user-lock',
				type: 'lessdanger',
				title: 'Take away posting presets, comments or emotes',
			},
		isOther &&
			isAdmin &&
			playerInfo?.bot && {
				id: 'bot',
				label: 'Bot status',
				iconFa: 'fas fa-robot',
				type: 'default',
				title: 'Change the bot category or verify it',
			},
		canBan && !playerInfo?.banned && {id: 'ban', label: 'Ban player', iconFa: 'fas fa-ban', type: 'danger', title: 'Ban the player'},
		canBan &&
			playerInfo?.banned &&
			(isAdmin || !selfSuspended) && {
				id: 'unban',
				label: 'Unban player',
				iconFa: 'fas fa-unlock',
				type: 'primary',
				title: 'Lift the ban',
			},
	].filter(Boolean);
	$: if (!actions.length) menuOpen = false;
</script>

<svelte:window on:click|capture={onWindowClick} on:keydown={e => e.key === 'Escape' && (menuOpen = false)} />

{#if isOther}
	<ReportButton
		type="text"
		animated={false}
		cls="profile-header-action"
		targetType={TARGET_PLAYER}
		targetId={playerId}
		targetName={name ?? ''}
		ownerId={playerId} />
{/if}

{#if actions.length}
	<Button
		type="text"
		iconFa="fas fa-user-shield"
		title="Moderate {name ?? 'the player'}"
		cls="profile-header-action"
		bind:buttonElement={menuButton}
		on:click={() => (menuOpen = !menuOpen)} />
	<Popover isOpen={menuOpen} referenceElement={menuButton} placement="bottom-end" spaceAway={6} zIndex={1000}>
		<div class="moderation-menu" bind:this={menuPanel} transition:fly={{y: -6, duration: 200}}>
			<span class="menu-label">Moderation</span>
			{#each actions as action (action.id)}
				<Button
					cls="moderation-menu-item"
					noMargin={true}
					type={action.type}
					iconFa={action.iconFa}
					label={action.label}
					title={action.title}
					on:click={() => choose(action.id)} />
			{/each}
		</div>
	</Popover>
{/if}

{#if dialog === 'restrict'}
	<RestrictDialog player={{id: playerId, name: name ?? playerId}} on:done={() => (dialog = null)} on:cancel={() => (dialog = null)} />
{:else if dialog === 'ban'}
	<div use:portal>
		<BanForm {playerId} playerName={name} accountStore={account} on:finished={() => (dialog = null)} />
	</div>
{:else if dialog === 'bot'}
	<div use:portal>
		<BotStatusForm {playerId} botInfo={playerInfo?.botInfo} on:finished={onBotStatusFinished} />
	</div>
{:else if dialog === 'unban'}
	<div use:portal>
		<Dialog type="confirm" title="Unban {name ?? 'the player'}" okButton="Unban" on:confirm={unban} on:cancel={() => (dialog = null)}>
			<div slot="content" class="unban-info">
				{#if selfSuspended}
					<span>They suspended their account themselves.</span>
				{:else}
					<span>Reason: <b>{ban?.banReason || 'not given'}</b></span>
				{/if}
				<span>{ban?.duration ? `Banned for ${Math.round(ban.duration / 86400)} days` : 'Permanent ban'}</span>
			</div>
		</Dialog>
	</div>
{/if}

<style>
	:global(.profile-header-action) {
		font-size: 1.5em !important;
		margin: 0 !important;
		text-shadow: 1px 1px 5px #00000069;
	}

	:global(.profile-header-action:hover) {
		scale: 1.1;
	}

	.moderation-menu {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		min-width: 11em;
		padding: 0.6em;
		background: #393939;
		border-radius: 0.75em;
		box-shadow: 0 4px 10px rgba(0, 0, 0, 0.4);
	}

	.menu-label {
		padding: 0 0.2em 0.1em;
		font-size: 0.75em;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		opacity: 0.6;
	}

	:global(.moderation-menu-item) {
		width: 100%;
		justify-content: flex-start !important;
	}

	.unban-info {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
		min-width: min(22em, 80vw);
	}
</style>
