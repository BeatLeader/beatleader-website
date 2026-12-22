<script>
	import {navigate} from 'svelte-routing';
	import {fade} from 'svelte/transition';
	import ssrConfig from '../ssr-config';
	import ContentBox from '../components/Common/ContentBox.svelte';
	import Button from '../components/Common/Button.svelte';
	import {APP_NAME} from '../utils/native-app';
	import {openLightbox} from '../utils/lightbox';

	// The release the downloads point at (https://github.com/BeatLeader/BeatLeader-Replayer/releases): update with each one.
	const REPO_URL = 'https://github.com/BeatLeader/BeatLeader-Replayer';
	const RELEASE = {
		version: '0.1.0',
		date: 'December 22, 2026',
		url: `${REPO_URL}/releases/tag/v0.1.0`,
	};
	const download = file => `${REPO_URL}/releases/download/v${RELEASE.version}/${file}`;

	const SYSTEMS = [
		{
			key: 'windows',
			name: 'Windows',
			icon: 'fab fa-windows',
			requirements: 'Windows 10 or 11, 64-bit',
			package: 'zip, no installer',
			size: '15.8 MB',
			url: download(`Beat-Saber-Replayer-${RELEASE.version}-windows-x64.zip`),
			steps: [
				'Unzip it and run <b>Beat Saber Replayer.exe</b>.',
				"The build isn't signed yet: if SmartScreen stops it, choose <b>More info</b>, then <b>Run anyway</b>.",
				'Answer <b>Yes</b> when it offers to open replays and BeatLeader links.',
			],
		},
		{
			key: 'macos',
			name: 'macOS',
			icon: 'fab fa-apple',
			requirements: 'macOS 11 or later, Apple silicon and Intel',
			package: 'zip',
			size: '29.9 MB',
			url: download(`Beat-Saber-Replayer-${RELEASE.version}-macos-universal.zip`),
			steps: [
				'Unzip it and move <b>Beat Saber Replayer</b> to Applications.',
				"It isn't notarized yet: when macOS blocks the first start, open <b>System Settings › Privacy &amp; Security</b> and click <b>Open Anyway</b>.",
				'Replays and BeatLeader links open in it from then on.',
			],
		},
		{
			key: 'linux',
			name: 'Linux',
			icon: 'fab fa-linux',
			requirements: 'x86-64: Ubuntu 22.04, Debian 12, Fedora 36 or newer',
			package: 'AppImage',
			size: '17.5 MB',
			url: download(`Beat-Saber-Replayer-${RELEASE.version}-linux-x86_64.AppImage`),
			steps: [
				'Make the AppImage executable (<b>chmod +x</b>, or <b>Allow executing</b> in its properties) and run it.',
				'Answer <b>Yes</b> when it offers to open replays and BeatLeader links.',
			],
		},
	];

	const FEATURES = [
		{
			icon: 'fas fa-vr-cardboard',
			title: 'Looks like the game',
			text: "The game's environments, lights, notes, sabers and walls, with its hit sounds.",
		},
		{
			icon: 'fas fa-magic',
			title: 'Modded maps',
			text: 'Chroma, Noodle Extensions, Mapping Extensions and Vivify maps, Cinema videos and HitScoreVisualizer configs.',
		},
		{
			icon: 'fas fa-folder-open',
			title: 'Your files',
			text: '<b>.bsor</b> replays, <b>.bsorlist</b> replay playlists, <b>.bplist</b> map playlists and map <b>.zip</b> files.',
		},
		{
			icon: 'fas fa-mouse-pointer',
			title: 'One click from here',
			text: 'Make it the replay player of this site and the replay buttons open in it.',
		},
	];

	const SCREENSHOTS = [
		{src: '/assets/replayer-app/windows.webp', alt: `${APP_NAME} on Windows, paused in a replay`, caption: 'Windows', width: 1448, height: 1056},
		{src: '/assets/replayer-app/macos.webp', alt: `${APP_NAME} on macOS, paused in a replay`, caption: 'macOS', width: 1227, height: 932},
	];

	const SETTINGS_LINK = '/settings#scores,score-web-replays';

	function detectSystem() {
		const ua = navigator.userAgent || '';
		const platform = navigator.userAgentData?.platform || navigator.platform || '';
		if (/iPhone|iPad|iPod|Android/i.test(ua)) return null;
		if (/Win/i.test(platform) || /Windows/.test(ua)) return 'windows';
		// iPads ask for desktop pages as a Mac: tell them apart by touch
		if (/Mac/i.test(platform) || /Mac OS X/.test(ua)) return navigator.maxTouchPoints > 1 ? null : 'macos';
		if (/Linux/i.test(platform) || /Linux/.test(ua)) return 'linux';
		return null;
	}

	const yours = SYSTEMS.find(s => s.key === detectSystem()) ?? null;

	function go(e, link) {
		e.preventDefault();
		navigate(link);
	}

	function scrollToDownloads() {
		document.getElementById('rapp-downloads')?.scrollIntoView({behavior: 'smooth', block: 'start'});
	}

	document.body.classList.add('slim');
	document.body.scrollIntoView({behavior: 'smooth'});
</script>

<svelte:head>
	<title>{APP_NAME} - {ssrConfig.name}</title>
</svelte:head>

<article class="rapp" transition:fade|global>
	<ContentBox>
		<h1 class="title is-3">{APP_NAME}</h1>
		<p class="rapp-faded">
			Version {RELEASE.version}, first release · Free and <a href={REPO_URL} target="_blank" rel="noreferrer">open source</a> ·
			<a href={RELEASE.url} target="_blank" rel="noreferrer">Release notes</a>
		</p>
		<p class="rapp-lead">Watch replays and map previews in a dedicated application. Open .bsor files from the filesystem.</p>

		<div class="rapp-actions">
			{#if yours}
				<Button type="primary" iconFa={yours.icon} label="Download for {yours.name}" url={yours.url} onlyurl={true} noMargin={true} />
				<Button iconFa="fas fa-chevron-down" label="Other systems" noMargin={true} on:click={scrollToDownloads} />
				<span class="rapp-faded">{yours.package}, {yours.size}</span>
			{:else}
				<Button type="primary" iconFa="fas fa-download" label="Downloads" noMargin={true} on:click={scrollToDownloads} />
				<span class="rapp-faded">Windows, macOS and Linux</span>
			{/if}
		</div>

		<div class="rapp-shots">
			{#each SCREENSHOTS as shot, i}
				<figure style="flex: {shot.width / shot.height}">
					<button class="rapp-shot" title="Show larger" on:click={() => openLightbox(SCREENSHOTS, i)}>
						<img src={shot.src} alt={shot.alt} width={shot.width} height={shot.height} loading="lazy" />
					</button>
					<figcaption class="rapp-faded">{shot.caption}</figcaption>
				</figure>
			{/each}
		</div>

		<div class="rapp-features">
			{#each FEATURES as feature}
				<div>
					<strong><i class={feature.icon}></i> {feature.title}</strong>
					<p>{@html feature.text}</p>
				</div>
			{/each}
		</div>
	</ContentBox>

	<ContentBox id="rapp-downloads">
		<h2 class="title is-4">Download</h2>
		<div class="rapp-downloads">
			{#each SYSTEMS as system}
				<div class="rapp-download">
					<div class="rapp-download-head">
						<i class={system.icon}></i>
						<div>
							<strong>{system.name}</strong>
							{#if system === yours}<span class="rapp-faded"> · your system</span>{/if}
							<div class="rapp-faded">{system.requirements}</div>
						</div>
					</div>
					<Button
						type={system === yours ? 'primary' : 'default'}
						iconFa="fas fa-download"
						label="{system.package}, {system.size}"
						url={system.url}
						onlyurl={true}
						noMargin={true} />
					<ol>
						{#each system.steps as step}
							<li>{@html step}</li>
						{/each}
					</ol>
				</div>
			{/each}
		</div>
		<p class="rapp-faded">
			Version {RELEASE.version}, {RELEASE.date}. Checksums and third-party notices are on the
			<a href={RELEASE.url} target="_blank" rel="noreferrer">GitHub release</a>. iPhone and iPad: later.
		</p>
	</ContentBox>

	<ContentBox>
		<h2 class="title is-4">Open this site's replays in the app</h2>
		<ol class="rapp-steps">
			<li><strong>Install it.</strong> Download the app for your system and start it once.</li>
			<li>
				<strong>Pick it in Settings.</strong> In <a href={SETTINGS_LINK} on:click={e => go(e, SETTINGS_LINK)}>Settings › Scores</a>, choose
				<b>{APP_NAME}</b> under <b>Web replays</b> and save.
			</li>
			<li>
				<strong>Click a replay.</strong> Your browser asks before it opens the app the first time and can remember the answer. When nothing
				opens within 3 seconds, a notice links back here and to the web Replayer.
			</li>
		</ol>
		<p class="rapp-faded">Copying a replay link, a middle click or Ctrl + click still gives the web Replayer.</p>
		<p class="rapp-faded rapp-help">Problems? <a href="https://github.com/BeatLeader/BeatLeader-Replayer/issues">Tell us</a>.</p>
	</ContentBox>
</article>

<style>
	p {
		margin-bottom: 0.5rem;
	}

	.rapp-faded {
		color: var(--faded);
		font-size: 0.875em;
	}

	.rapp-lead {
		margin: 0.75rem 0 1rem;
	}

	.rapp-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
	}

	.rapp-shots {
		display: flex;
		gap: 1rem;
		margin-top: 1.5rem;
	}

	.rapp-shots figure {
		min-width: 0;
		margin: 0;
	}

	.rapp-shot {
		display: block;
		width: 100%;
		padding: 0;
		border: none;
		background: none;
		cursor: zoom-in;
	}

	.rapp-shot img {
		display: block;
		width: 100%;
		height: auto;
	}

	.rapp-shots figcaption {
		margin-top: 0.25rem;
		text-align: center;
	}

	.rapp-features {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 1rem 1.5rem;
		margin-top: 1.5rem;
	}

	.rapp-features i {
		width: 1.25em;
		color: var(--faded);
	}

	.rapp-features p {
		margin: 0.25rem 0 0;
		font-size: 0.9em;
	}

	.rapp-downloads {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		margin-bottom: 1rem;
	}

	.rapp-download {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 0 1.25rem;
	}

	.rapp-download:first-child {
		padding-left: 0;
	}

	.rapp-download:last-child {
		padding-right: 0;
	}

	.rapp-download + .rapp-download {
		border-left: 1px solid var(--row-separator);
	}

	.rapp-download-head {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.rapp-download-head > i {
		width: 1.75rem;
		font-size: 1.75rem;
		text-align: center;
	}

	ol {
		margin-left: 1.25rem;
		list-style: decimal;
	}

	.rapp-download ol {
		font-size: 0.9em;
	}

	li {
		margin-bottom: 0.25rem;
	}

	.rapp-steps {
		margin-bottom: 0.75rem;
	}

	.rapp-help {
		margin-top: 1rem;
	}

	@media screen and (max-width: 1100px) {
		.rapp-features {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media screen and (max-width: 900px) {
		.rapp-downloads {
			grid-template-columns: minmax(0, 1fr);
			gap: 1.25rem;
		}

		.rapp-download,
		.rapp-download:first-child,
		.rapp-download:last-child {
			padding: 0;
		}

		.rapp-download + .rapp-download {
			padding-top: 1.25rem;
			border-left: none;
			border-top: 1px solid var(--row-separator);
		}
	}

	@media screen and (max-width: 600px) {
		.rapp-shots {
			flex-direction: column;
		}

		.rapp-features {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
