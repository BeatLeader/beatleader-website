<script>
	import {navigate} from 'svelte-routing';
	import {formatNumber} from '../../utils/format';

	// The player in the middle, each peer around them: closer and with a thicker line the more seeds linked them
	export let playerName;
	export let peers;
	export let mapsById;

	const WIDTH = 800;
	const HEIGHT = 540;
	const CX = 400;
	const CY = 272;
	const NEAR = 80;
	const FAR = 245;
	const TOP_GAP = Math.PI / 5; // left free for the ring labels
	const NAMED = 12;
	const SEEDS_LISTED = 6;

	let box;
	let hovered = null;
	let tooltip = {x: 0, y: 0};

	const gcd = (a, b) => (b ? gcd(b, a % b) : a);
	const shorten = name => (name.length > 18 ? name.slice(0, 17) + '…' : name);

	function layout(peers) {
		const n = peers.length;
		const maxLinks = Math.max(1, ...peers.map(p => p.seeds.length));
		const maxSuggestions = Math.max(1, ...peers.map(p => p.suggestions));
		const radius = links => FAR - (maxLinks > 1 ? (links - 1) / (maxLinks - 1) : 1) * (FAR - NEAR);

		// A step coprime with the count spreads the most linked around the circle instead of side by side
		let step = Math.max(1, Math.round(n * 0.382));
		while (n > 1 && gcd(step, n) !== 1) step++;

		const nodes = peers.map((peer, i) => {
			const angle = -Math.PI / 2 + TOP_GAP / 2 + ((((i * step) % n) + 0.5) / n) * (2 * Math.PI - TOP_GAP);
			const cos = Math.cos(angle);
			const sin = Math.sin(angle);
			const r = radius(peer.seeds.length);
			return {
				...peer,
				x: CX + r * cos,
				y: CY + r * sin,
				labelX: CX + (r + 16) * cos,
				labelY: CY + (r + 16) * sin + 4,
				anchor: Math.abs(cos) < 0.3 ? 'middle' : cos > 0 ? 'start' : 'end',
				size: peer.suggestions ? 4 + 5 * Math.sqrt(peer.suggestions / maxSuggestions) : 4,
				lineWidth: 0.75 + 3.25 * (peer.seeds.length / maxLinks),
			};
		});
		const rings = [...new Set([1, Math.ceil(maxLinks / 2), maxLinks])].map(links => ({links, r: radius(links)}));
		return {nodes, rings};
	}

	function show(node, e) {
		hovered = node;
		const rect = box.getBoundingClientRect();
		tooltip = {x: Math.min(e.clientX - rect.left + 14, Math.max(0, rect.width - 230)), y: e.clientY - rect.top + 14};
	}

	function open(node, e) {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		navigate(`/u/${node.id}`);
	}

	const seedNames = node => [...new Set(node.seeds.map(id => mapsById[id]?.name).filter(Boolean))];

	$: ({nodes, rings} = layout(peers));
</script>

<div class="graph" bind:this={box}>
	<svg viewBox="0 0 {WIDTH} {HEIGHT}" role="group" aria-label="Similar players, closer to {playerName} the more maps they share">
		{#each rings as { links, r }}
			<circle class="ring" cx={CX} cy={CY} {r} />
			<text class="ring-label" x={CX} y={CY - r - 4}>{links} seed{links === 1 ? '' : 's'}</text>
		{/each}

		{#each nodes as node (node.id)}
			<line x1={CX} y1={CY} x2={node.x} y2={node.y} stroke-width={node.lineWidth} class:hovered={hovered === node} />
		{/each}

		{#each nodes as node (node.id)}
			<!-- In a <g>: directly in the each block, Svelte makes an HTML link, which shows nothing in an SVG -->
			<g>
				<a
					href="/u/{node.id}"
					aria-label="{node.name}, {node.seeds.length} shared seeds, {node.suggestions} suggestions"
					on:click={e => open(node, e)}
					on:mousemove={e => show(node, e)}
					on:mouseleave={() => (hovered = null)}>
					<circle class="dot" class:hollow={!node.suggestions} cx={node.x} cy={node.y} r={node.size} />
					<circle class="hit" cx={node.x} cy={node.y} r={Math.max(node.size + 6, 12)} />
				</a>
			</g>
		{/each}

		{#each nodes.slice(0, NAMED) as node (node.id)}
			<text class="peer-name" x={node.labelX} y={node.labelY} text-anchor={node.anchor}>{shorten(node.name)}</text>
		{/each}

		<circle class="player" cx={CX} cy={CY} r="14" />
		<text class="peer-name player-label" x={CX} y={CY + 32} text-anchor="middle">{playerName}</text>
	</svg>

	{#if hovered}
		{@const names = seedNames(hovered)}
		<div class="tooltip" style="left: {tooltip.x}px; top: {tooltip.y}px">
			<strong>{hovered.name}</strong>
			<div>{formatNumber(hovered.pp, 0)}pp</div>
			<div>
				Found on {hovered.seeds.length} seed{hovered.seeds.length === 1 ? '' : 's'}, brought {hovered.suggestions} suggestion{hovered.suggestions ===
				1
					? ''
					: 's'}
			</div>
			<div class="seeds">{names.slice(0, SEEDS_LISTED).join(', ')}{names.length > SEEDS_LISTED ? '…' : ''}</div>
		</div>
	{/if}
</div>

<style>
	.graph {
		position: relative;
		max-width: 800px;
		margin: 0 auto;
	}

	svg {
		display: block;
		width: 100%;
	}

	.ring {
		fill: none;
		stroke: var(--textColor, white);
		stroke-opacity: 0.2;
		stroke-dasharray: 3 4;
	}

	text {
		fill: var(--textColor, white);
	}

	.ring-label {
		font-size: 11px;
		text-anchor: middle;
		opacity: 0.6;
	}

	line {
		stroke: var(--textColor, white);
		stroke-opacity: 0.22;
	}

	line.hovered {
		stroke: var(--beatleader-primary);
		stroke-opacity: 1;
	}

	.dot {
		fill: var(--beatleader-primary);
		stroke: var(--beatleader-primary);
		stroke-width: 1.5;
	}

	.dot.hollow {
		fill: var(--foreground, black);
	}

	.hit {
		fill: transparent;
	}

	.peer-name {
		font-size: 12px;
		stroke: var(--foreground, black);
		stroke-width: 3;
		paint-order: stroke;
		pointer-events: none;
	}

	.player {
		fill: var(--textColor, white);
	}

	.player-label {
		font-size: 13px;
		font-weight: 600;
	}

	.tooltip {
		position: absolute;
		z-index: 10;
		max-width: 18em;
		padding: 0.5em 0.7em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 8px;
		font-size: 0.85em;
		background: rgb(26 26 26);
		pointer-events: none;
	}

	.seeds {
		opacity: 0.6;
	}
</style>
