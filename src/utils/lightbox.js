import {mount} from 'svelte';
import {writable} from 'svelte/store';
import ImageLightbox from '../components/Common/ImageLightbox.svelte';

const lightbox = writable(null);

let mounted = false;

export function openLightbox(images, index = 0) {
	if (!images.length) return;
	if (!mounted) {
		mount(ImageLightbox, {target: document.body, props: {store: lightbox}});
		mounted = true;
	}
	lightbox.set({images, index: Math.min(Math.max(index, 0), images.length - 1)});
}
