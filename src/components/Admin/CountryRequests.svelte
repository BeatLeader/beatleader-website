<script>
	import {navigate} from 'svelte-routing';
	import {dateFromUnix, formatDateRelative} from '../../utils/date';
	import {formatNumber} from '../../utils/format';
	import {debounce} from '../../utils/debounce';
	import {reeApi} from '../../utils/reesabers';
	import {errorText} from '../../utils/notify';
	import Pager from '../Common/Pager.svelte';
	import Button from '../Common/Button.svelte';
	import Spinner from '../Common/Spinner.svelte';
	import Avatar from '../Common/Avatar.svelte';
	import Flag from '../Common/Flag.svelte';
	import PlayerNameWithFlag from '../Common/PlayerNameWithFlag.svelte';
	import Select from '../Settings/Select.svelte';

	const itemsPerPage = 20;
	const NOT_SET = 'not set';

	const statuses = [
		{value: 'manual', name: 'Needs moderator', icon: 'fa-user-clock'},
		{value: 'pending', name: 'Auto review', icon: 'fa-hourglass-half'},
		{value: 'approved', name: 'Approved', icon: 'fa-check'},
		{value: 'rejected', name: 'Declined', icon: 'fa-ban'},
		{value: 'cancelled', name: 'Withdrawn', icon: 'fa-rotate-left'},
	];
	const statusInfo = Object.fromEntries(statuses.map(s => [s.value, s]));
	const kinds = [
		{value: 'all', name: 'Requests and earlier changes', icon: 'fa-layer-group'},
		{value: 'new', name: 'Requests', icon: 'fa-paper-plane'},
		{value: 'historical', name: 'Earlier changes', icon: 'fa-clock-rotate-left'},
	];
	const sortValues = [
		{value: 'date', name: 'Date', icon: 'fa-clock'},
		{value: 'rank', name: 'Rank in the new country', icon: 'fa-ranking-star'},
		{value: 'pp', name: 'PP', icon: 'fa-chart-line'},
	];

	const regionNames = new Intl.DisplayNames(['en'], {type: 'region'});
	function countryName(country) {
		if (!country || country == NOT_SET) return 'No country';
		try {
			return regionNames.of(country.toUpperCase()) ?? country;
		} catch {
			return country;
		}
	}

	let requests = null;
	let groups = [];
	let total = 0;
	let page = 1;
	let status = 'manual';
	let kind = 'all';
	let search = '';
	let sortBy = 'date';
	let order = 'desc';
	let loading = false;
	let error = null;
	let lastRequest = null;
	let running = false;
	let runResult = null;

	let deciding = null;
	let note = '';
	let banChanges = false;
	let resolving = false;

	async function fetchRequests(page, status, kind, search, sortBy, order) {
		const params = new URLSearchParams({page, count: itemsPerPage, sortBy, order, status});
		if (kind != 'all') params.set('historical', kind == 'historical');
		if (search.trim().length) params.set('search', search.trim());

		const request = (lastRequest = params.toString());
		loading = true;
		error = null;
		try {
			const result = await reeApi('GET', `moderation/countryrequests?${params}`);
			if (request != lastRequest) return;

			requests = result.data;
			groups = result.groups ?? [];
			total = result.metadata.total;
		} catch (e) {
			error = errorText(e);
		} finally {
			if (request == lastRequest) loading = false;
		}
	}

	function refresh() {
		fetchRequests(page, status, kind, search, sortBy, order);
	}

	function startDeciding(request, approve) {
		deciding = {request, approve};
		note = '';
		banChanges = false;
	}

	async function resolve() {
		const {request, approve} = deciding;
		resolving = true;
		try {
			const params = new URLSearchParams({approve, banChanges});
			if (note.trim().length) params.set('note', note.trim());
			await reeApi('POST', `moderation/countryrequest/${request.id}/resolve?${params}`);
			deciding = null;
		} catch (e) {
			error = errorText(e);
		} finally {
			resolving = false;
		}
		refresh();
	}

	async function runReview() {
		running = true;
		runResult = null;
		try {
			runResult = await reeApi('POST', 'moderation/countryrequests/run');
		} catch (e) {
			runResult = {error: errorText(e)};
		} finally {
			running = false;
		}
		refresh();
	}

	function reportText(report) {
		if (!report.reviewed) return report.error ? 'Review failed' : 'Nothing was pending';

		const tokens = (report.inputTokens ?? 0) + (report.outputTokens ?? 0);
		return (
			`${report.reviewed} reviewed, ${report.approved} approved, ${report.manual} sent to moderators` +
			(tokens ? `, ${formatNumber(tokens, 0)} tokens` : '')
		);
	}

	function setFilters(changes) {
		({status, kind, search, sortBy, order} = {status, kind, search, sortBy, order, ...changes});
		page = 1;
		deciding = null;
	}

	const onSearchInput = debounce(e => setFilters({search: e.target.value}), 500);

	function statusOptions(groups) {
		const counts = Object.fromEntries(groups.map(g => [g.status, g.count]));
		const all = groups.reduce((sum, g) => sum + g.count, 0);

		return [
			...statuses.map(s => ({value: s.value, name: `${s.name} · ${formatNumber(counts[s.value] ?? 0, 0)}`, icon: s.icon})),
			{value: 'all', name: `All statuses · ${formatNumber(all, 0)}`, icon: 'fa-layer-group'},
		];
	}

	function asPlayer(request) {
		const p = request.player;
		return {
			playerId: request.playerId,
			name: p?.name ?? request.playerId,
			playerInfo: p ? {avatar: p.avatar, country: {country: p.country}, pp: p.pp, rank: p.rank, banned: p.banned} : null,
		};
	}

	function parseScoreCountries(value) {
		if (!value) return [];
		return value.split('; ').map(part => {
			const match = part.match(/^(before|after) (.*)$/);
			const list = match ? match[2] : part;
			return {
				label: match?.[1] ?? null,
				items:
					list == 'none'
						? []
						: list.split(',').map(item => {
								const index = item.lastIndexOf(':');
								return {country: item.slice(0, index), count: parseInt(item.slice(index + 1), 10) || 0};
							}),
			};
		});
	}

	function countryRank(rank, players) {
		if (!rank) return 'unranked';
		return `#${formatNumber(rank, 0)} of ${formatNumber(players, 0)}`;
	}

	function relative(timeset) {
		return formatDateRelative(dateFromUnix(timeset));
	}

	function exact(timeset) {
		return dateFromUnix(timeset)?.toLocaleString();
	}

	function decisionText(request, approve) {
		if (request.historical) {
			return approve
				? `Keep ${countryName(request.newCountry)} as the player's country?`
				: `Put ${countryName(request.oldCountry)} back as the player's country?`;
		}
		return approve
			? `Move the player to ${countryName(request.newCountry)}?`
			: `Decline the move to ${countryName(request.newCountry)}? The player can ask again in a week.`;
	}

	function resolvedText(request) {
		const by = request.resolvedBy ? `by ${request.resolvedByName ?? request.resolvedBy}` : 'by the auto review';
		if (request.status == 'cancelled') return `withdrawn by the player, ${relative(request.resolvedTimeset)}`;
		return `${by}, ${relative(request.resolvedTimeset)}`;
	}

	$: fetchRequests(page, status, kind, search, sortBy, order);
	$: options = statusOptions(groups);
</script>

<div class="list-toolbar">
	<div class="filters">
		<Select value={status} {options} fontSize={0.8} fontPadding={0.4} on:change={e => setFilters({status: e.detail.value})} />
		<Select value={kind} options={kinds} fontSize={0.8} fontPadding={0.4} on:change={e => setFilters({kind: e.detail.value})} />
		<Select
			value={sortBy}
			options={sortValues}
			fontSize={0.8}
			fontPadding={0.4}
			on:change={e => setFilters({sortBy: e.detail.value})} />
		<Button
			cls="order-toggle"
			type="text"
			iconFa="fas {order === 'asc' ? 'fa-arrow-up-1-9' : 'fa-arrow-down-9-1'}"
			title={order === 'asc' ? 'Ascending' : 'Descending'}
			noMargin={true}
			on:click={() => setFilters({order: order === 'asc' ? 'desc' : 'asc'})} />
		{#if requests}
			<span class="total">{formatNumber(total, 0)} {total == 1 ? 'request' : 'requests'}</span>
		{/if}
	</div>
	<div class="toolbar-right">
		<label class="search" class:has-value={search.trim().length}>
			<i class="fas fa-search"></i>
			<input type="text" placeholder="Player, name or country code..." value={search} on:input={onSearchInput} />
		</label>
		<div class="run-button">
			<Button
				type="primary"
				iconFa="fas fa-robot"
				label={running ? 'Reviewing...' : 'Review pending now'}
				title="Send the pending requests to Claude right away. They are picked up every couple of minutes anyway"
				loading={running}
				disabled={running}
				noMargin={true}
				on:click={runReview} />
		</div>
	</div>
</div>

{#if runResult}
	<p class="notice" class:has-error={runResult.error}>
		<i class="fas fa-robot"></i>
		<span>
			{reportText(runResult)}
			{#if runResult.error}<span class="problem">{runResult.error}</span>{/if}
		</span>
	</p>
{/if}

{#if error}
	<p class="notice has-error"><i class="fas fa-circle-xmark"></i><span class="problem">{error}</span></p>
{/if}

{#if !requests && loading}
	<Spinner />
{:else if requests}
	<div class="requests" class:loading>
		{#each requests as request (request.id)}
			{@const info = statusInfo[request.status] ?? {name: request.status, icon: 'fa-question'}}
			{@const open = request.status == 'manual' || request.status == 'pending'}
			<div class="request {request.status}">
				<div class="request-player">
					<Avatar player={asPlayer(request)} cls="is-32x32 clickable" on:click={() => navigate(`/u/${request.playerId}`)} />
					<div class="player-info">
						<PlayerNameWithFlag player={asPlayer(request)} on:click={() => navigate(`/u/${request.playerId}`)} />
						<div class="meta">
							{#if request.player?.rank}
								<span class="chip"
									>#{formatNumber(request.player.rank, 0)} · {formatNumber(request.player.pp ?? 0, 2)}pp</span>
							{/if}
							{#if request.player?.banned}
								<span class="chip danger">banned</span>
							{/if}
							{#if request.player?.changeBanned}
								<span class="chip danger" title="The player can't change their country">changes banned</span>
							{/if}
						</div>
					</div>
				</div>

				<div class="request-change">
					<div class="countries">
						<span class="country old" title={countryName(request.oldCountry)}>
							{#if request.oldCountry && request.oldCountry != NOT_SET}<Flag country={request.oldCountry} />{/if}
							{request.oldCountry ?? NOT_SET}
						</span>
						<i class="fas fa-arrow-right arrow"></i>
						<span class="country new" title={countryName(request.newCountry)}>
							<Flag country={request.newCountry} />
							{countryName(request.newCountry)}
						</span>
						{#if request.historical}
							<span class="chip" title="Changed before country requests existed, queued by the backfill">earlier change</span>
						{/if}
					</div>
					<div class="time" title={exact(request.timeset)}>
						{request.historical ? 'changed' : 'asked'}
						{relative(request.timeset)}
					</div>
					{#if request.message}
						<div class="message">{request.message}</div>
					{/if}
					<div class="signals">
						{#if request.pp > 0}
							<span class="signal" title="Global rank and pp when reviewed">
								<i class="fas fa-globe"></i> #{formatNumber(request.rank, 0)} · {formatNumber(request.pp, 2)}pp
							</span>
						{/if}
						{#if request.oldCountry && request.oldCountry != NOT_SET && (request.pp > 0 || request.oldCountryPlayers)}
							<span class="signal" title="Rank in {countryName(request.oldCountry)}">
								<Flag country={request.oldCountry} />
								{countryRank(request.oldCountryRank, request.oldCountryPlayers)}
							</span>
						{/if}
						{#if request.pp > 0 || request.newCountryPlayers}
							<span
								class="signal"
								class:top={request.newCountryRank > 0 && request.newCountryRank <= 10}
								title="Rank in {countryName(request.newCountry)}">
								<Flag country={request.newCountry} />
								{countryRank(request.newCountryRank, request.newCountryPlayers)}
							</span>
						{/if}
					</div>
					{#if request.scoreCountries}
						<div class="score-countries" title="Where the scores were uploaded from">
							<i class="fas fa-location-dot"></i>
							{#each parseScoreCountries(request.scoreCountries) as part}
								<span class="score-part">
									{#if part.label}<span class="part-label">{part.label}</span>{/if}
									{#if !part.items.length}<span class="part-label">none</span>{/if}
									{#each part.items as item}
										<span class="score-country" title={countryName(item.country)}>
											{#if item.country.length == 2}<Flag country={item.country} />{:else}{item.country}{/if}
											{formatNumber(item.count, 0)}
										</span>
									{/each}
								</span>
							{/each}
						</div>
					{/if}
				</div>

				<div class="request-verdict">
					<span class="status {request.status}"><i class="fas {info.icon}"></i> {info.name}</span>
					{#if request.aiReason}
						<div class="ai-reason" title="Auto review, {exact(request.aiReviewTimeset)}">
							<i class="fas fa-robot"></i>
							{request.aiReason}
						</div>
					{/if}
					{#if request.resolvedTimeset}
						<div class="time" title={exact(request.resolvedTimeset)}>{resolvedText(request)}</div>
					{/if}
					{#if request.resolution}
						<div class="resolution">{request.resolution}</div>
					{/if}
				</div>

				<div class="request-actions">
					{#if open}
						<Button
							label={request.historical ? 'Keep' : 'Approve'}
							title={request.historical ? 'Keep the new country' : 'Move the player to the new country'}
							type="green"
							noMargin={true}
							disabled={resolving}
							on:click={() => startDeciding(request, true)} />
						<Button
							label={request.historical ? 'Put back' : 'Decline'}
							title={request.historical ? 'Put the old country back' : "Keep the player's country"}
							type="danger"
							noMargin={true}
							disabled={resolving}
							on:click={() => startDeciding(request, false)} />
					{/if}
				</div>

				{#if deciding?.request === request}
					<div class="request-confirm">
						<span>{decisionText(request, deciding.approve)}</span>
						<input
							type="text"
							maxlength="500"
							bind:value={note}
							placeholder={deciding.approve || request.historical
								? 'Note for the log (optional)'
								: 'Reason, shown to the player (optional)'} />
						{#if !request.player?.changeBanned}
							<label class="ban-changes" title="The player won't be able to change their country again">
								<input type="checkbox" bind:checked={banChanges} />
								Ban country changes
							</label>
						{/if}
						<div class="confirm-buttons">
							<Button
								label="Confirm"
								type={deciding.approve ? 'green' : 'danger'}
								noMargin={true}
								loading={resolving}
								disabled={resolving}
								on:click={resolve} />
							<Button label="Cancel" noMargin={true} disabled={resolving} on:click={() => (deciding = null)} />
						</div>
					</div>
				{/if}
			</div>
		{/each}
	</div>

	{#if !requests.length}
		<div class="empty">
			<i class="fas fa-earth-europe"></i>
			<p>
				{search.trim().length
					? 'No requests match the filters'
					: status == 'manual'
						? 'Nothing waits for a moderator'
						: 'No requests'}
			</p>
		</div>
	{/if}

	{#if total > itemsPerPage}
		<Pager
			totalItems={total}
			{itemsPerPage}
			itemsPerPageValues={null}
			currentPage={page - 1}
			on:page-changed={e => (page = (e?.detail?.page ?? 0) + 1)} />
	{/if}
{/if}

<style>
	.list-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
		padding: 0 0.1em 0.6em;
	}

	.filters,
	.toolbar-right {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.4em;
		font-size: 0.95em;
	}

	.toolbar-right {
		flex: 0 1 34em;
		justify-content: flex-end;
	}

	.filters :global(.order-toggle) {
		font-size: 0.9em;
	}

	.total {
		margin-left: 0.3em;
		color: var(--faded, #999);
		font-size: 0.9em;
	}

	.run-button {
		font-size: 0.85rem;
	}

	.search {
		display: flex;
		align-items: center;
		gap: 0.5em;
		flex: 1 1 16em;
		min-width: 12em;
		padding: 0.35em 0.7em;
		border: 1px solid var(--faded);
		border-radius: 4px;
		background-color: var(--dimmed);
		font-size: 0.85em;
		cursor: text;
	}

	.search:hover,
	.search:focus-within {
		background-color: var(--background);
	}

	.search.has-value {
		border-color: rgba(255, 100, 150, 0.5);
	}

	.search i {
		color: var(--faded, #999);
	}

	.search input {
		flex: 1;
		min-width: 0;
		padding: 0;
		border: none;
		outline: none;
		background: transparent;
		color: inherit;
		font: inherit;
	}

	.notice {
		display: flex;
		align-items: center;
		gap: 0.6em;
		margin: 0 0 0.6em;
		padding: 0.5em 0.8em;
		border-radius: 8px;
		font-size: 0.9em;
		background-color: color-mix(in srgb, var(--textColor, white) 5%, transparent);
	}

	.notice.has-error {
		background-color: rgba(255, 60, 60, 0.08);
	}

	.problem {
		color: #ff6b6b;
	}

	.notice .problem {
		margin-left: 0.4em;
	}

	.requests {
		transition: opacity 200ms;
	}

	.requests.loading {
		opacity: 0.5;
		pointer-events: none;
	}

	.request {
		display: grid;
		grid-template-columns: minmax(12em, 16em) minmax(16em, 1fr) minmax(12em, 18em) auto;
		align-items: center;
		gap: 0.5em 1em;
		padding: 0.6em 0.4em 0.6em 0.6em;
		border-bottom: 1px solid var(--row-separator);
		border-left: 3px solid transparent;
	}

	.request.manual {
		border-left-color: #e8c34a;
	}

	.request.pending {
		border-left-color: #5fa8ff;
	}

	.request.approved,
	.request.rejected,
	.request.cancelled {
		opacity: 0.75;
	}

	.request-player {
		display: flex;
		align-items: center;
		gap: 0.6em;
		min-width: 0;
	}

	.request-player :global(figure) {
		flex-shrink: 0;
	}

	.player-info {
		display: flex;
		flex-direction: column;
		gap: 0.25em;
		min-width: 0;
		font-weight: 600;
	}

	.meta {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.3em;
		font-size: 0.75em;
		font-weight: normal;
	}

	.chip,
	.status,
	.signal {
		padding: 0.1em 0.45em;
		border-radius: 4px;
		white-space: nowrap;
		background-color: color-mix(in srgb, var(--textColor, white) 10%, transparent);
	}

	.chip.danger {
		color: #ff6b6b;
	}

	.request-change {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
		min-width: 0;
		word-break: break-word;
	}

	.countries {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5em;
	}

	.country {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
	}

	.country.old {
		color: var(--faded, #999);
	}

	.country.new {
		font-weight: 600;
	}

	.countries .chip {
		font-size: 0.75em;
	}

	.arrow {
		color: var(--faded, #999);
		font-size: 0.85em;
	}

	.message,
	.resolution {
		padding: 0.3em 0.5em;
		border-radius: 4px;
		background-color: color-mix(in srgb, var(--textColor, white) 5%, transparent);
		font-size: 0.9em;
		white-space: pre-wrap;
	}

	.signals,
	.score-countries {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.3em;
		font-size: 0.8em;
	}

	.signal.top {
		color: #e8c34a;
	}

	.score-countries > i {
		color: var(--faded, #999);
	}

	.score-part {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
	}

	.score-part + .score-part {
		margin-left: 0.4em;
	}

	.part-label {
		color: var(--faded, #999);
	}

	.score-country {
		white-space: nowrap;
	}

	.time {
		color: var(--faded, #999);
		font-size: 0.85em;
	}

	.request-verdict {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.3em;
		font-size: 0.9em;
	}

	.status {
		font-size: 0.9em;
	}

	.status.manual {
		color: #e8c34a;
	}

	.status.pending {
		color: #5fa8ff;
	}

	.status.approved {
		color: #6fd36f;
	}

	.status.rejected {
		color: #ff6b6b;
	}

	.ai-reason {
		opacity: 0.85;
	}

	.ai-reason i {
		color: var(--faded, #999);
	}

	.request-actions {
		display: flex;
		gap: 0.5em;
		font-size: 0.85rem;
	}

	.request-confirm {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5em;
		padding-top: 0.5em;
		border-top: 1px solid color-mix(in srgb, var(--textColor, white) 8%, transparent);
		font-size: 0.9em;
	}

	.request-confirm input[type='text'] {
		flex: 1;
		min-width: 14em;
		padding: 0.35em 0.6em;
		border: 1px solid var(--faded);
		border-radius: 4px;
		background-color: var(--dimmed);
		color: inherit;
		font: inherit;
	}

	.ban-changes {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		white-space: nowrap;
		cursor: pointer;
	}

	.confirm-buttons {
		display: flex;
		gap: 0.4em;
		font-size: 0.9rem;
	}

	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.6em;
		padding: 3em 1em;
		text-align: center;
	}

	.empty i {
		font-size: 2.5em;
		opacity: 0.3;
	}

	.empty p {
		margin: 0;
		font-size: 1.1em;
	}

	@media screen and (max-width: 1100px) {
		.request {
			grid-template-columns: minmax(12em, 16em) 1fr auto;
		}

		.request-actions {
			grid-column: 3;
			grid-row: 1;
		}

		.request-verdict {
			grid-column: 1 / -1;
			grid-row: 2;
		}
	}

	@media screen and (max-width: 767px) {
		.request {
			grid-template-columns: 1fr;
		}

		.request-actions,
		.request-verdict {
			grid-column: auto;
			grid-row: auto;
		}

		.search {
			flex: 1 1 100%;
		}
	}
</style>
