<script>
	import {navigate} from 'svelte-routing';
	import {fade, slide} from 'svelte/transition';
	import {pageFade} from '../utils/view-transition';
	import {keepPresetsList, takeReturnedList} from '../utils/preset-morph';
	import {cubicOut} from 'svelte/easing';
	import {MetaTags} from 'svelte-meta-tags';
	import ssrConfig from '../ssr-config';
	import {CURRENT_URL} from '../network/queues/beatleader/api-queue';
	import createAccountStore from '../stores/beatleader/account';
	import {
		createBuildFiltersFromLocation,
		buildSearchFromFiltersWithDefaults,
		processStringFilter,
		processIntFilter,
		processBoolFilter,
	} from '../utils/filters';
	import {debounce} from '../utils/debounce';
	import {errorText, useNotify} from '../utils/notify';
	import {presetParts, presetTags, reeApi, isAdminRole, loadPresetEmotes, rememberPresetsList} from '../utils/reesabers';
	import AsideBox from '../components/Common/AsideBox.svelte';
	import Pager from '../components/Common/Pager.svelte';
	import Button from '../components/Common/Button.svelte';
	import Spinner from '../components/Common/Spinner.svelte';
	import Switcher from '../components/Common/Switcher.svelte';
	import TabSwitcher from '../components/Common/TabSwitcher.svelte';
	import Select from '../components/Settings/Select.svelte';
	import PresetCard from '../components/Presets/PresetCard.svelte';

	export let page = 1;
	export let location;

	const ITEMS_PER_PAGE = 24;
	const EDITOR_URL = 'https://reesabers.beatleader.com/';
	const isMobile = window.innerWidth < 767;
	const metaTitle = `ReeSabers presets / ${ssrConfig.name}`;
	const metaImage = CURRENT_URL + 'assets/favicon-196x196.png';
	const description = 'Sabers, notes, menu pointers and more for the ReeSabers mod, shared by the community.';

	const params = [
		{key: 'search', default: '', process: processStringFilter},
		{key: 'sort', default: 'new', process: processStringFilter},
		{key: 'order', default: 'desc', process: processStringFilter},
		{key: 'parts', default: 0, process: processIntFilter},
		{key: 'tags', default: 0, process: processIntFilter},
		{key: 'player', default: '', process: processStringFilter},
		{key: 'removed', default: false, process: processBoolFilter},
		{key: 'liked', default: false, process: processBoolFilter},
		{key: 'unseen', default: false, process: processBoolFilter},
		{key: 'shared', default: false, process: processBoolFilter},
	];
	const QUERY_FILTERS = ['search', 'parts', 'tags', 'player', 'removed', 'liked', 'unseen', 'shared'];
	const buildFiltersFromLocation = createBuildFiltersFromLocation(params);

	const sortOptions = [
		{value: 'new', name: 'Newest', icon: 'fa-clock'},
		{value: 'trending', name: 'Trending', icon: 'fa-arrow-trend-up', title: 'Most upvotes and comments in the last two weeks'},
		{value: 'top', name: 'Top rated', icon: 'fa-thumbs-up', title: 'Upvotes minus downvotes'},
		{value: 'downloads', name: 'Downloads', icon: 'fa-download'},
		{value: 'comments', name: 'Comments', icon: 'fa-comment'},
		{value: 'updated', name: 'Recently updated', icon: 'fa-pen'},
		{value: 'name', name: 'Name', icon: 'fa-font'},
	];

	const tabOption = (value, label, icon) => ({value, label, iconFa: `fas ${icon}`, url: '/reepresets', cls: 'presets-tab-button'});
	const allTab = tabOption('all', 'ReeSabers presets', 'fa-wand-magic-sparkles');
	const mineTab = tabOption('mine', 'My presets', 'fa-user');
	const likedTab = tabOption('liked', 'Liked', 'fa-thumbs-up');
	const sharedTab = tabOption('shared', 'Shared with me', 'fa-user-group');

	const flagOptions = (list, color) => list.map(({bit, label, iconFa}) => ({key: bit, label, iconFa, color}));
	const partOptions = flagOptions(presetParts, 'var(--beatleader-primary)');
	const tagOptions = flagOptions(presetTags, '#1f6fb2');
	const seenOptions = [
		{
			key: 'unseen',
			label: 'Hide seen',
			iconFa: 'fas fa-eye-slash',
			color: '#1f6fb2',
			title: 'Hide presets you opened, unless they got new files since',
		},
	];
	const statusOptions = [
		{key: 'published', label: 'Published', iconFa: 'fas fa-eye', color: '#2e7d32'},
		{key: 'removed', label: 'Removed', iconFa: 'fas fa-ban', color: '#c0392b'},
	];

	const account = createAccountStore();
	const notify = useNotify();

	let currentPage = pageFromProp();
	let filters = buildFiltersFromLocation(location);
	let search = filters.search;
	let styleOpen = !!filters.tags;

	const cached = takeReturnedList(listQuery(currentPage, filters));

	let presets = cached?.presets ?? [];
	let totalItems = cached?.totalItems ?? 0;
	let loading = !cached;
	let error = null;
	let requestId = 0;

	let invites = [];
	let answering = null;

	document.body.classList.remove('slim');
	loadPresetEmotes();
	fetchPresets(currentPage, filters, !!cached);

	$: location && onLocationChanged(location);
	$: rememberPresetsList(presetsUrl(filters, currentPage));
	$: loggedIn = !!$account?.id;
	$: isAdmin = isAdminRole($account?.player?.playerInfo?.role);
	$: myPresets = loggedIn && filters.player === $account.id;
	$: myPresets ? loadInvites() : (invites = []);
	$: filtersActive =
		filters.search || filters.parts || filters.tags || (filters.player && !myPresets) || filters.removed || filters.unseen;
	$: tabOptions = loggedIn ? [allTab, mineTab, likedTab, sharedTab] : [allTab];
	$: currentTab = filters.shared ? sharedTab : filters.liked ? likedTab : myPresets ? mineTab : allTab;
	$: emptyText = filtersActive
		? 'No presets match the filters.'
		: filters.liked
			? 'Presets you upvote show up here.'
			: filters.shared
				? 'Presets other players share with you show up here.'
				: myPresets
					? "You haven't published a preset yet."
					: 'No presets yet.';

	function presetsUrl(filters, page) {
		const query = buildSearchFromFiltersWithDefaults(filters, params);
		return `/reepresets/${page}${query.length ? '?' + query : ''}`;
	}

	function pageFromProp() {
		return parseInt(page, 10) || 1;
	}

	function listQuery(pageNumber, currentFilters) {
		const query = new URLSearchParams({
			page: pageNumber,
			count: ITEMS_PER_PAGE,
			sort: currentFilters.sort,
			order: currentFilters.order,
		});
		for (const key of QUERY_FILTERS) {
			if (currentFilters[key]) query.set(key, currentFilters[key]);
		}
		return query.toString();
	}

	async function fetchPresets(pageNumber, currentFilters, quiet = false) {
		const id = ++requestId;
		if (!quiet) loading = true;
		error = null;

		const query = listQuery(pageNumber, currentFilters);
		try {
			const result = await reeApi('GET', `reepresets?${query}`);
			if (id !== requestId) return;
			presets = result.data;
			totalItems = result.metadata.total;
			keepPresetsList(query, presets, totalItems);
		} catch (e) {
			if (id !== requestId || quiet) return;
			presets = [];
			totalItems = 0;
			error = e.message;
		} finally {
			if (id === requestId) loading = false;
		}
	}

	async function loadInvites() {
		try {
			invites = (await reeApi('GET', 'reepresets?invited=true&count=50&sort=new')).data ?? [];
		} catch {
			invites = [];
		}
	}

	async function answerInvite(preset, accept) {
		answering = preset.id;
		try {
			if (accept) await reeApi('POST', `reepreset/${preset.id}/collaboration`);
			else await reeApi('DELETE', `reepreset/${preset.id}/collaborators/${encodeURIComponent($account.id)}`);
			invites = invites.filter(invite => invite.id !== preset.id);
			notify(accept ? `You're a co-author of ${preset.name} now` : 'Invite declined', 'success');
			if (accept) fetchPresets(currentPage, filters);
		} catch (e) {
			notify(errorText(e));
			loadInvites();
		} finally {
			answering = null;
		}
	}

	function apply(newFilters, newPage = 1, replace = false) {
		filters = newFilters;
		currentPage = newPage;
		window.history[replace ? 'replaceState' : 'pushState']({}, '', presetsUrl(filters, currentPage));
		fetchPresets(currentPage, filters);
	}

	const applySearch = debounce(value => apply({...filters, search: value.trim()}, 1, true), 400);

	function toggleFlag(key, bit) {
		apply({...filters, [key]: filters[key] ^ bit});
	}

	function onPageChanged(event) {
		if (event.detail.initial || !Number.isFinite(event.detail.page)) return;
		apply(filters, event.detail.page + 1, true);
		window.scrollTo({top: 0, behavior: 'smooth'});
	}

	function clearFilters() {
		search = '';
		apply({...filters, search: '', parts: 0, tags: 0, player: myPresets ? filters.player : '', removed: false, unseen: false});
	}

	function onTabChanged(tab) {
		apply({
			...filters,
			player: tab.value === 'mine' ? $account.id : '',
			liked: tab.value === 'liked',
			shared: tab.value === 'shared',
			removed: false,
		});
	}

	function onLocationChanged(location) {
		const fromLocation = buildFiltersFromLocation(location);
		if (JSON.stringify(fromLocation) === JSON.stringify(filters) && pageFromProp() === currentPage) return;
		filters = fromLocation;
		search = filters.search;
		currentPage = pageFromProp();
		fetchPresets(currentPage, filters);
	}
</script>

<svelte:head>
	<title>{metaTitle}</title>
</svelte:head>

<section class="align-content">
	<article class="page-content" transition:pageFade|global>
		<div class="presets-switcher">
			<TabSwitcher values={tabOptions} value={currentTab} on:change={e => onTabChanged(e.detail)} />
		</div>

		<div class="list-box content-box">
			<div class="list-toolbar">
				<div class="toolbar-actions">
					{#if loggedIn}
						<button class="tool-button primary" on:click={() => navigate('/reepresets/publish')}>
							<i class="fas fa-plus"></i><span>Publish a preset</span>
						</button>
					{/if}
					<a class="tool-button" href={EDITOR_URL} target="_blank" rel="noopener" title="Open the ReeSabers web editor">
						<i class="fas fa-pen-ruler"></i><span>Make a preset</span>
					</a>
				</div>
				<div class="sorting">
					{#if !loading}
						<span class="presets-count">{totalItems} {totalItems === 1 ? 'preset' : 'presets'}</span>
					{/if}
					<Select
						value={filters.sort}
						options={sortOptions}
						fontSize={0.8}
						fontPadding={0.4}
						on:change={e => apply({...filters, sort: e.detail.value})} />
					<Button
						cls="order-toggle"
						type="text"
						iconFa="fas {filters.order === 'asc' ? 'fa-arrow-up-1-9' : 'fa-arrow-down-9-1'}"
						title={filters.order === 'asc' ? 'Ascending' : 'Descending'}
						on:click={() => apply({...filters, order: filters.order === 'asc' ? 'desc' : 'asc'})} />
				</div>
			</div>

			{#if myPresets && invites.length}
				<section class="invites" transition:slide={{duration: 300, easing: cubicOut}}>
					<div class="invites-title">
						<i class="fas fa-user-plus"></i>
						<span>Co-author invites</span>
						<span class="invites-count">{invites.length}</span>
						<small>Accept to be listed among the authors, it shows up with your presets then.</small>
					</div>
					<div class="presets-grid">
						{#each invites as preset (preset.id)}
							<div class="invite" out:fade={{duration: 200}}>
								<PresetCard {preset} />
								<div class="invite-actions">
									<button
										class="tool-button primary"
										disabled={answering === preset.id}
										on:click={() => answerInvite(preset, true)}><i class="fas fa-check"></i><span>Accept</span></button>
									<button
										class="tool-button"
										disabled={answering === preset.id}
										on:click={() => answerInvite(preset, false)}
										><i class="fas fa-xmark"></i><span>Decline</span></button>
								</div>
							</div>
						{/each}
					</div>
				</section>
			{/if}

			{#if error}
				<div class="presets-empty">Failed to load presets: {error}</div>
			{:else if loading && !presets.length}
				<div class="presets-empty"><Spinner width="2em" height="2em" /></div>
			{:else if presets.length}
				<div class="presets-grid" class:dimmed={loading}>
					{#each presets as preset (preset.id)}
						<PresetCard {preset} />
					{/each}
				</div>
				{#if totalItems > ITEMS_PER_PAGE}
					<Pager
						currentPage={currentPage - 1}
						itemsPerPage={ITEMS_PER_PAGE}
						{totalItems}
						itemsPerPageValues={null}
						on:page-changed={onPageChanged} />
				{/if}
			{:else}
				<div class="presets-empty">
					<p>{emptyText}</p>
					{#if filtersActive}
						<Button label="Clear filters" iconFa="fas fa-filter-circle-xmark" type="text" on:click={clearFilters} />
					{/if}
				</div>
			{/if}
		</div>
	</article>

	<aside transition:pageFade|global>
		<AsideBox title="Filters" faicon="fas fa-filter" boolname={isMobile ? 'presetsFiltersShownMobile' : 'presetsFiltersShown'}>
			<section class="filter search-filter" class:has-value={search.length}>
				<i class="fas fa-search"></i>
				<input
					type="text"
					class="search"
					placeholder="Search by name or author..."
					bind:value={search}
					on:input={() => applySearch(search)} />
			</section>

			{#if loggedIn}
				<section class="filter">
					<Switcher
						values={seenOptions}
						value={filters.unseen ? seenOptions : []}
						multi={true}
						on:change={() => apply({...filters, unseen: !filters.unseen})} />
				</section>
			{/if}

			<section class="filter">
				<Switcher
					values={partOptions}
					value={partOptions.filter(o => filters.parts & o.key)}
					multi={true}
					on:change={e => toggleFlag('parts', e.detail.key)} />
			</section>

			<section class="filter dropdown-filter" class:has-value={!!filters.tags}>
				<div
					class="dropdown-header"
					role="button"
					tabindex="0"
					on:click={() => (styleOpen = !styleOpen)}
					on:keydown={e => e.key === 'Enter' && (styleOpen = !styleOpen)}>
					<div class="header-content">
						<i class="fas fa-tags"></i>
						<span>Style</span>
					</div>
					<i class="fas fa-chevron-{styleOpen ? 'up' : 'down'}"></i>
				</div>
				{#if styleOpen}
					<div class="dropdown-content" transition:slide={{duration: 500, easing: cubicOut}}>
						<Switcher
							values={tagOptions}
							value={tagOptions.filter(o => filters.tags & o.key)}
							multi={true}
							on:change={e => toggleFlag('tags', e.detail.key)} />
					</div>
				{/if}
			</section>

			{#if isAdmin}
				<section class="filter">
					<Switcher
						values={statusOptions}
						value={statusOptions[filters.removed ? 1 : 0]}
						on:change={e => apply({...filters, removed: e.detail.key === 'removed', player: '', liked: false})} />
					<div class="moderation-link">
						<Button
							label="Moderation log"
							iconFa="fas fa-clipboard-list"
							type="text"
							noMargin={true}
							on:click={() => navigate('/reepresets/moderation')} />
					</div>
				</section>
			{/if}

			{#if filtersActive}
				<Button label="Clear filters" iconFa="fas fa-filter-circle-xmark" type="text" noMargin={true} on:click={clearFilters} />
			{/if}
		</AsideBox>
	</aside>
</section>

<MetaTags
	title={metaTitle}
	{description}
	openGraph={{
		title: metaTitle,
		description,
		images: [{url: metaImage}],
		siteName: ssrConfig.name,
	}}
	twitter={{
		handle: '@handle',
		site: '@beatleader_',
		cardType: 'summary',
		title: metaTitle,
		description,
		image: metaImage,
		imageAlt: metaTitle,
	}} />

<style>
	.align-content {
		display: flex;
		justify-content: center;
		min-width: 0;
	}

	.page-content {
		max-width: 65em;
		width: 100%;
		min-width: 0;
	}

	aside {
		width: 100%;
		max-width: 27em;
		min-width: 0;
	}

	.presets-switcher {
		margin-left: 0.6em;
	}

	.presets-switcher :global(.presets-tab-button) {
		margin-bottom: -0.5em !important;
		height: 3.5em;
		border-radius: 12px 12px 0 0 !important;
	}

	.presets-switcher :global(.presets-tab-button span) {
		font-weight: 900;
		text-align: center;
		white-space: break-spaces;
		margin-right: -0.3em;
	}

	.list-box {
		position: relative;
		margin: 0 10px 16px;
		padding: 0.6em 0.8em 0.4em;
		border-radius: 0 12px 12px 12px;
		background: var(--foreground);
		box-shadow: 0 2px 10px rgb(0 0 0 / 33%);
	}

	.list-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
		padding: 0 0.1em 0.8em;
	}

	.toolbar-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4em;
	}

	.sorting {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.3em 0.5em;
		font-size: 0.95em;
	}

	.sorting :global(.order-toggle) {
		margin-bottom: 0 !important;
	}

	.presets-count {
		color: color-mix(in srgb, var(--textColor, white) 55%, transparent);
		font-size: 0.9em;
	}

	.tool-button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.3em;
		height: 1.3em;
	}

	.sorting :global(.order-toggle i) {
		line-height: 1.3em;
	}

	.tool-button {
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		height: 2.1em;
		padding: 0 0.9em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 0.5em;
		background-color: color-mix(in srgb, var(--textColor, white) 7%, transparent);
		color: color-mix(in srgb, var(--textColor, white) 87%, transparent);
		font-family: inherit;
		font-size: 0.9em;
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color 0.15s,
			border-color 0.15s,
			filter 0.15s;
	}

	.tool-button:hover {
		background-color: color-mix(in srgb, var(--textColor, white) 13%, transparent);
		border-color: color-mix(in srgb, var(--textColor, white) 25%, transparent);
		color: color-mix(in srgb, var(--textColor, white) 87%, transparent);
	}

	.tool-button.primary {
		border-color: transparent;
		color: white;
		background: linear-gradient(135deg, var(--beatleader-primary), #b3007a);
		box-shadow: 0 2px 8px rgb(235 0 140 / 30%);
	}

	.tool-button.primary:hover {
		filter: brightness(1.12);
	}

	.presets-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1.2em;
		margin: 0 0 1.2em;
		transition: opacity 0.2s;
	}

	.presets-grid.dimmed {
		opacity: 0.5;
	}

	.invites {
		margin: 0 0 1.2em;
		padding: 0.7em 0.7em 0;
		border: 1px solid #1f8bff80;
		border-radius: 10px;
		background: #1f8bff14;
	}

	.invites-title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.3em 0.5em;
		margin-bottom: 0.7em;
		font-weight: 700;
	}

	.invites-title small {
		flex-basis: 100%;
		font-weight: 400;
		color: color-mix(in srgb, var(--textColor, white) 60%, transparent);
	}

	.invites-count {
		padding: 0 0.5em;
		border-radius: 1em;
		background: #1f8bff;
		color: white;
		font-size: 0.8em;
	}

	.invite {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		min-width: 0;
	}

	.invite-actions {
		display: flex;
		gap: 0.4em;
	}

	.invite-actions .tool-button {
		flex: 1;
		justify-content: center;
	}

	.tool-button:disabled {
		opacity: 0.6;
		cursor: progress;
	}

	.presets-empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5em;
		padding: 3em 1em;
		opacity: 0.8;
	}

	aside .filter {
		margin-bottom: 1.5rem;
	}

	.search-filter {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
		border: 1px solid var(--faded);
		border-radius: 4px;
		background-color: var(--dimmed);
	}

	.search-filter:hover,
	.search-filter:focus-within {
		background-color: var(--background);
	}

	.search-filter input {
		flex: 1;
		min-width: 0;
		padding: 0;
		line-height: 1.5;
		background-color: transparent;
		border: none;
		outline: none;
		color: inherit;
		font-size: 1em;
	}

	.dropdown-filter {
		border: 1px solid var(--faded);
		border-radius: 4px;
		background-color: var(--foreground);
	}

	.search-filter.has-value,
	.dropdown-filter.has-value {
		border-color: rgba(255, 100, 150, 0.5);
	}

	.dropdown-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.75rem 1rem;
		background-color: var(--dimmed);
		border-radius: 3px;
		cursor: pointer;
		user-select: none;
	}

	.dropdown-header:hover {
		background-color: var(--background);
	}

	.header-content {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.dropdown-content {
		padding: 1rem;
		background-color: var(--foreground);
		border-radius: 0 0 3px 3px;
	}

	.moderation-link {
		display: flex;
		justify-content: center;
		margin-top: 0.4em;
		font-size: 0.85em;
	}

	@media screen and (max-width: 1275px) {
		.align-content {
			flex-direction: column-reverse;
			align-items: center;
		}

		aside {
			max-width: 65em;
		}
	}

	@media screen and (max-width: 767px) {
		.list-box {
			margin-inline: 0.5em;
			padding-inline: 0.5em;
		}

		.presets-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.7em;
		}
	}

	@media screen and (max-width: 560px) {
		.presets-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
