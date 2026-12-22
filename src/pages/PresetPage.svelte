<script>
	import {getContext} from 'svelte';
	import {navigate} from 'svelte-routing';
	import {pageFade} from '../utils/view-transition';
	import {takePresetRequest, closePresetPage} from '../utils/preset-morph';
	import {MetaTags} from 'svelte-meta-tags';
	import {errorText, useNotify} from '../utils/notify';
	import ssrConfig from '../ssr-config';
	import {CURRENT_URL} from '../network/queues/beatleader/api-queue';
	import createAccountStore from '../stores/beatleader/account';
	import {
		reeApi,
		isVideoLink,
		loadPresetEmotes,
		setPresetKey,
		getPresetKey,
		presetPageUrl,
		presetAuthors,
		presetsListUrl,
		joinNames,
		COLLABORATION,
		PRESET_VISIBILITY,
	} from '../utils/reesabers';
	import {TARGET_PRESET} from '../utils/moderation';
	import Spinner from '../components/Common/Spinner.svelte';
	import Button from '../components/Common/Button.svelte';
	import PresetHeader from '../components/Presets/PresetHeader.svelte';
	import PresetGallery from '../components/Presets/PresetGallery.svelte';
	import PresetFiles from '../components/Presets/PresetFiles.svelte';
	import PresetSideList from '../components/Presets/PresetSideList.svelte';
	import EmoteBar from '../components/Presets/EmoteBar.svelte';
	import Markdown from '../components/Presets/Markdown.svelte';
	import PresetComments from '../components/Presets/PresetComments.svelte';
	import PresetEditor from '../components/Presets/PresetEditor.svelte';
	import PresetShareDialog from '../components/Presets/PresetShareDialog.svelte';
	import ReportDialog from '../components/Moderation/ReportDialog.svelte';

	export let id;

	const account = createAccountStore();
	const notify = useNotify();
	const listUrl = presetsListUrl();
	const {open, close} = getContext('simple-modal');

	const CONFIRM_ACTIONS = {
		remove: {label: 'Remove', run: () => moderate('remove')},
		leave: {label: 'Leave', run: () => leave()},
		uncredit: {label: 'Stop being listed', run: () => leaveCollaboration()},
		delete: {label: 'Delete', run: () => deletePreset()},
	};

	document.body.classList.remove('slim');
	loadPresetEmotes();

	let preset = null;
	let loading = true;
	let error = null;
	let editing = false;
	let gallery;
	let galleryElement;
	let confirming = null;
	let reporting = false;
	let reason = '';
	let busy = false;
	let seenMarked = null;
	let descriptionExpanded = false;
	let descriptionHeight = 0;
	let descriptionClampHeight = 0;
	let descriptionClamped = false;

	$: load(id);
	$: currentId = $account?.id ?? null;
	$: if (preset && currentId) markSeen(preset.id);
	$: isOwner = !!preset && currentId === preset.owner.id;
	$: canReport = !!currentId && !isOwner && preset?.status === 0 && preset?.visibility !== PRESET_VISIBILITY.private;
	$: voteBlocked = !currentId
		? 'Log in to vote'
		: isOwner || preset?.collaboration === COLLABORATION.accepted
			? "You can't vote on your own preset"
			: preset?.status !== 0
				? 'Removed presets take no votes'
				: null;
	$: if (!descriptionExpanded) descriptionClamped = descriptionHeight > descriptionClampHeight + 1;

	$: metaTitle = `${preset?.name ?? 'Preset'} / ReeSabers presets / ${ssrConfig.name}`;
	$: metaDescription = preset ? `ReeSabers preset by ${joinNames(presetAuthors(preset).map(author => author.name))}` : 'ReeSabers preset';
	$: metaImage =
		preset?.previewLink ??
		(preset?.coverLink && !isVideoLink(preset.coverLink) ? preset.coverLink : CURRENT_URL + 'assets/favicon-196x196.png');

	async function load(presetId) {
		loading = true;
		editing = false;
		confirming = null;
		descriptionExpanded = false;
		const key = new URLSearchParams(location.search).get('key');
		if (key) setPresetKey(presetId, key);
		try {
			preset = await (takePresetRequest(presetId) ?? reeApi('GET', `reepreset/${presetId}`));
			if (preset.linkKey) setPresetKey(presetId, preset.linkKey);
			error = null;
		} catch (e) {
			preset = null;
			error = e.status === 404 ? 'This preset does not exist, was removed or is private.' : e.message;
		} finally {
			loading = false;
		}
	}

	function markSeen(presetId) {
		if (seenMarked === presetId) return;
		seenMarked = presetId;
		reeApi('POST', `reepreset/${presetId}/seen`).catch(() => {});
	}

	const fail = e => notify(errorText(e));

	function askConfirm(kind) {
		confirming = kind;
		reason = '';
	}

	function confirmText(kind, preset) {
		if (kind === 'remove') return 'Hide this preset from everyone but its owner?';
		if (kind === 'delete') return 'Delete this preset with all its files and comments? This cannot be undone.';
		if (kind === 'uncredit')
			return `Stop being listed as a co-author? Only ${preset.owner.name} can invite you again.${
				preset.visibility === PRESET_VISIBILITY.public ? '' : " It's not public, so you won't be able to open it either."
			}`;
		if (preset.visibility !== PRESET_VISIBILITY.public)
			return `Give back your access? You won't be able to open it unless ${preset.owner.name} shares it again.`;
		return preset.canEdit
			? "Give back your access? It stays public, but you won't be able to edit it anymore."
			: 'Take it off your shared presets? It stays public.';
	}

	async function moderate(action) {
		busy = true;
		try {
			preset = await reeApi('POST', `reepreset/${preset.id}/moderation`, {action, reason: reason.trim() || null});
			confirming = null;
			reason = '';
		} catch (e) {
			fail(e);
		} finally {
			busy = false;
		}
	}

	async function deletePreset() {
		busy = true;
		try {
			await reeApi('DELETE', `reepreset/${preset.id}${reason.trim() ? `?reason=${encodeURIComponent(reason.trim())}` : ''}`);
			notify('Preset deleted', 'success');
			navigate(listUrl);
		} catch (e) {
			fail(e);
			busy = false;
		}
	}

	async function leave() {
		busy = true;
		try {
			await reeApi('DELETE', `reepreset/${preset.id}/shares/${encodeURIComponent(currentId)}`);
			confirming = null;
			if (preset.visibility === PRESET_VISIBILITY.public) {
				preset = {...preset, shared: false, canEdit: preset.canManage};
				notify('You left it, it stays public', 'success');
			} else {
				notify('You left it', 'success');
				navigate('/reepresets?shared=true');
			}
		} catch (e) {
			fail(e);
		} finally {
			busy = false;
		}
	}

	async function acceptCollaboration() {
		busy = true;
		try {
			preset = await reeApi('POST', `reepreset/${preset.id}/collaboration`);
			notify("You're listed as a co-author now", 'success');
		} catch (e) {
			fail(e);
		} finally {
			busy = false;
		}
	}

	async function leaveCollaboration(declined = false) {
		busy = true;
		try {
			await reeApi('DELETE', `reepreset/${preset.id}/collaborators/${encodeURIComponent(currentId)}`);
			confirming = null;
			notify(declined ? 'Invite declined' : "You're not listed as a co-author anymore", 'success');
			if (preset.visibility === PRESET_VISIBILITY.public || preset.shared) {
				preset = {
					...preset,
					collaboration: null,
					collaborators: (preset.collaborators ?? []).filter(c => c.player.id !== currentId && !c.pending),
				};
			} else {
				navigate(listUrl);
			}
		} catch (e) {
			fail(e);
		} finally {
			busy = false;
		}
	}

	function share() {
		open(PresetShareDialog, {preset, close: () => close(), onChange: updated => (preset = updated)});
	}

	function showVariant(fileId) {
		gallery?.showViewer(fileId);
		galleryElement?.scrollIntoView({behavior: 'smooth', block: 'center'});
	}

	const showPreview = () => showVariant(preset.previewFileId ?? preset.files[0]?.id ?? null);

	async function copyLink() {
		const byLink = preset.visibility === PRESET_VISIBILITY.link;
		try {
			await navigator.clipboard.writeText(presetPageUrl(preset.id, byLink ? (preset.linkKey ?? getPresetKey(preset.id)) : null));
			notify(
				preset.visibility === PRESET_VISIBILITY.private
					? "Link copied. The preset is private, it opens only for its owner and the players it's shared with"
					: 'Link copied',
				'success'
			);
		} catch {
			notify('Failed to copy the link');
		}
	}
</script>

<svelte:head>
	<title>{metaTitle}</title>
</svelte:head>

<section class="preset-page" transition:pageFade|global>
	<a class="back" href={listUrl} on:click|preventDefault={() => closePresetPage(preset, listUrl)}
		><i class="fas fa-arrow-left"></i> All presets</a>

	{#if loading && !preset}
		<div class="preset-message"><Spinner width="2em" height="2em" /></div>
	{:else if error}
		<div class="preset-message">{error}</div>
	{:else if preset}
		{#if preset.status === 1}
			<div class="preset-banner">
				<i class="fas fa-ban"></i>
				<span>
					Removed by moderators{preset.moderationReason ? `: ${preset.moderationReason}` : ''}. Only {isOwner ? 'you' : 'owner'} and
					moderators can see it.
				</span>
			</div>
		{/if}

		{#if preset.collaboration === COLLABORATION.pending}
			<div class="preset-banner invite">
				<i class="fas fa-user-plus"></i>
				<span><b>{preset.owner.name}</b> invited you as a co-author. Accept to be listed among its authors.</span>
				<div class="invite-buttons">
					<Button
						label="Accept"
						iconFa="fas fa-check"
						type="green"
						noMargin={true}
						disabled={busy}
						on:click={acceptCollaboration} />
					<Button label="Decline" type="text" noMargin={true} disabled={busy} on:click={() => leaveCollaboration(true)} />
				</div>
			</div>
		{/if}

		<PresetHeader
			{preset}
			{busy}
			{voteBlocked}
			onPreview={showPreview}
			onCopyLink={copyLink}
			onEdit={() => ((editing = true), (confirming = null))}
			onShare={share}
			onLeave={() => askConfirm('leave')}
			onLeaveAuthors={() => askConfirm('uncredit')}
			onModerate={moderate}
			onConfirm={askConfirm}
			onReport={canReport ? () => (reporting = true) : null} />

		{#if reporting}
			<ReportDialog
				targetType={TARGET_PRESET}
				targetId={preset.id}
				targetName={preset.name}
				on:done={() => ((reporting = false), (preset = {...preset, reported: true}))}
				on:cancel={() => (reporting = false)} />
		{/if}

		{#if confirming}
			<div class="preset-box content-box preset-confirm">
				<span>{confirmText(confirming, preset)}</span>
				{#if !isOwner && confirming !== 'leave' && confirming !== 'uncredit'}
					<input type="text" placeholder="Reason (shown to the owner and in the log)" maxlength="500" bind:value={reason} />
				{/if}
				<div class="preset-confirm-buttons">
					<Button
						label={CONFIRM_ACTIONS[confirming].label}
						type="danger"
						noMargin={true}
						disabled={busy}
						on:click={CONFIRM_ACTIONS[confirming].run} />
					<Button label="Cancel" type="text" noMargin={true} disabled={busy} on:click={() => (confirming = null)} />
				</div>
			</div>
		{/if}

		{#if editing}
			<PresetEditor
				{preset}
				on:changed={e => (preset = e.detail)}
				on:saved={e => ((preset = e.detail), (editing = false))}
				on:cancel={() => load(preset.id)} />
		{:else}
			<div class="preset-body">
				<div class="preset-main content-box">
					{#key preset.id}
						<div bind:this={galleryElement}>
							<PresetGallery bind:this={gallery} {preset} />
						</div>
						<EmoteBar presetId={preset.id} reactions={preset.reactions} canReact={!!currentId && preset.status === 0} />
					{/key}
					{#if preset.description}
						<div class="preset-description">
							<div
								class="description-clamp"
								class:expanded={descriptionExpanded}
								class:faded={descriptionClamped && !descriptionExpanded}
								bind:clientHeight={descriptionClampHeight}>
								<div bind:clientHeight={descriptionHeight}><Markdown text={preset.description} /></div>
							</div>
							{#if descriptionClamped}
								<button class="description-toggle" on:click={() => (descriptionExpanded = !descriptionExpanded)}>
									{descriptionExpanded ? 'Show less' : 'Show more'}
									<i class="fas fa-chevron-{descriptionExpanded ? 'up' : 'down'}"></i>
								</button>
							{/if}
						</div>
					{/if}
				</div>

				<aside class="preset-side">
					<PresetSideList presetId={preset.id} ownerId={preset.owner.id} ownerName={preset.owner.name} remixOf={preset.remixOf} />
				</aside>

				<div class="preset-box preset-download content-box">
					<h2 class="preset-box-title">Download</h2>
					<PresetFiles {preset} onPreview={showVariant} />
				</div>
			</div>

			<div class="preset-box content-box">
				<PresetComments presetId={preset.id} ownerId={preset.owner.id} {currentId} canRestrict={preset.canModerate} />
			</div>
		{/if}
	{/if}
</section>

<MetaTags
	title={metaTitle}
	description={metaDescription}
	openGraph={{
		title: metaTitle,
		description: metaDescription,
		images: [{url: metaImage}],
		siteName: ssrConfig.name,
	}}
	twitter={{
		handle: '@handle',
		site: '@beatleader_',
		cardType: 'summary_large_image',
		title: metaTitle,
		description: metaDescription,
		image: metaImage,
		imageAlt: metaTitle,
	}} />

<style>
	.preset-page {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		box-sizing: border-box;
		width: 100%;
		max-width: 75em;
		margin: 0 auto;
		padding: 0.5em 10px 2em;
	}

	.back {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		margin-left: 0.8em;
		font-size: 0.9em;
		opacity: 0.75;
		color: inherit !important;
	}

	.back:hover {
		opacity: 1;
	}

	.preset-message {
		display: flex;
		justify-content: center;
		padding: 4em 1em;
		opacity: 0.8;
	}

	.preset-banner {
		display: flex;
		align-items: center;
		gap: 0.6em;
		padding: 0.6em 1em;
		border-radius: 10px;
		background: #c0392b40;
		border: 1px solid #c0392b;
	}

	.preset-banner.invite {
		flex-wrap: wrap;
		background: #1f8bff2e;
		border-color: #1f8bff;
	}

	.preset-banner.invite span {
		flex: 1;
		min-width: 12em;
	}

	.invite-buttons {
		display: flex;
		align-items: center;
		gap: 0.4em;
		margin-left: auto;
	}

	.preset-body {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 21em;
		gap: 0.8em;
		align-items: stretch;
	}

	.preset-side {
		position: relative;
		min-width: 0;
	}

	.preset-download {
		grid-column: 1 / -1;
	}

	.preset-main,
	.preset-box {
		padding: 0.8em;
		border-radius: 12px;
		background: var(--foreground);
		box-shadow: 0 2px 10px rgb(0 0 0 / 33%);
	}

	.preset-main {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		min-width: 0;
	}

	.preset-description {
		padding-top: 0.7em;
		border-top: 1px solid color-mix(in srgb, var(--textColor, white) 8%, transparent);
	}

	.description-clamp {
		max-height: 10em;
		overflow: hidden;
	}

	.description-clamp.expanded {
		max-height: none;
	}

	.description-clamp.faded {
		mask-image: linear-gradient(to bottom, black 65%, transparent);
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.description-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		margin-top: 0.3em;
		padding: 0;
		border: none;
		background: none;
		color: var(--beatleader-primary);
		font-size: 0.9em;
		cursor: pointer;
	}

	.description-toggle:hover {
		text-decoration: underline;
	}

	.preset-box-title {
		margin: 0 0 0.5em;
		font-size: 1.1em;
		font-weight: 700;
		text-transform: none;
	}

	.preset-confirm {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
		border: 1px solid #f9071666;
	}

	.preset-confirm input {
		padding: 0.4em 0.6em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 6px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
		color: inherit;
	}

	.preset-confirm-buttons {
		display: flex;
		gap: 0.6em;
	}

	@media screen and (max-width: 900px) {
		.preset-body {
			grid-template-columns: minmax(0, 1fr);
		}

		.preset-side {
			order: 1;
		}
	}

	@media screen and (max-width: 767px) {
		.preset-page {
			padding-inline: 0;
		}

		.preset-main,
		.preset-box,
		.preset-banner {
			border-radius: 0;
		}
	}
</style>
