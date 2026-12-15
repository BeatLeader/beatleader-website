<script>
	import {createEventDispatcher} from 'svelte';
	import {reeApi} from '../../utils/reesabers';
	import {errorText} from '../../utils/notify';
	import Pager from '../Common/Pager.svelte';
	import Spinner from '../Common/Spinner.svelte';

	export let url;
	export let perPage;
	export let empty;
	export let page = 1;
	export let total = 0;

	const dispatch = createEventDispatcher();

	let items = [];
	let loading = true;
	let error = null;
	let requestId = 0;

	$: url, page, reload();

	export async function reload() {
		const id = ++requestId;
		loading = true;
		try {
			const result = await reeApi('GET', `${url}${url.includes('?') ? '&' : '?'}page=${page}&count=${perPage}`);
			if (id !== requestId) return;
			items = result.data;
			total = result.metadata.total;
			error = null;
			dispatch('loaded', {items, page});
		} catch (e) {
			if (id === requestId) error = errorText(e);
		} finally {
			if (id === requestId) loading = false;
		}
	}
</script>

{#if loading && !items.length}
	<div class="mod-message"><Spinner /></div>
{:else if error}
	<div class="mod-message">{error}</div>
{:else if !items.length}
	<div class="mod-message">{empty}</div>
{:else}
	<slot {items} />
	{#if total > perPage}
		<Pager
			currentPage={page - 1}
			itemsPerPage={perPage}
			totalItems={total}
			itemsPerPageValues={null}
			on:page-changed={e => !e.detail.initial && Number.isFinite(e.detail.page) && (page = e.detail.page + 1)} />
	{/if}
{/if}
