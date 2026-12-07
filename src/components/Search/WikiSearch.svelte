<script>
	import {createEventDispatcher} from 'svelte';
	import {navigate} from 'svelte-routing';
	import GenericSearch from './GenericSearch.svelte';
	import WikiHeader from './WikiHeader.svelte';
	import WikiItem from './WikiItem.svelte';

	export let value = '';
	export let priority = 6;

	const dispatch = createEventDispatcher();

	const key = Symbol('wiki');

	const ITEMS_PER_PAGE = 10;
	const WIKI_SEARCH_URL = 'https://beatleader.wiki/_api/sites/86918001-4f2a-4cd5-8f6d-24f0241d5a8b/pages/search';

	let filters = {
		search: '',
	};

	function onMessage(event) {
		const message = event?.detail;
		if (!message) return;

		switch (message?.type) {
			case 'select':
				if (message?.value?.id) {
					navigate(`https://beatleader.wiki/${message.value.locale}/${message.value.path}`);
					dispatch('close');
				}
				break;
		}
	}

	async function fetchPage(filters, page = 1, itemsPerPage = ITEMS_PER_PAGE) {
		const params = new URLSearchParams({query: filters.search, offset: (page - 1) * itemsPerPage, limit: itemsPerPage});
		const response = await fetch(`${WIKI_SEARCH_URL}?${params}`).then(r => r.json());
		return {
			metadata: {page, total: response?.totalHits ?? 0, itemsPerPage},
			data: response?.results ?? [],
		};
	}

	$: if (value?.length) filters.search = value;
</script>

<GenericSearch
	{key}
	{filters}
	{fetchPage}
	itemsPerPage={ITEMS_PER_PAGE}
	header={WikiHeader}
	item={WikiItem}
	noItems="No events found."
	url="https://beatleader.wiki"
	{priority}
	on:message={onMessage}
	on:close />
