const BACKDROP_W = 16;
const BACKDROP_H = 9;
// prettier-ignore
const BACKDROP = [
	22, 23, 53, 22, 24, 55, 23, 25, 57, 24, 26, 61, 26, 27, 65, 28, 30, 71, 31, 32, 77, 33, 35, 84, 36, 38, 91, 39, 41, 98, 40, 42, 100, 38, 40, 95, 35, 37, 86, 34, 36, 84, 33, 35, 81, 32, 34, 79,
	20, 21, 48, 21, 22, 49, 21, 23, 51, 23, 24, 54, 24, 25, 58, 26, 27, 63, 28, 30, 70, 31, 32, 76, 34, 35, 84, 36, 38, 90, 36, 38, 91, 34, 36, 83, 32, 34, 78, 31, 33, 75, 31, 32, 74, 30, 31, 72,
	19, 20, 42, 19, 20, 43, 20, 21, 44, 20, 22, 47, 22, 23, 50, 23, 24, 55, 25, 26, 60, 28, 29, 67, 30, 32, 74, 32, 33, 77, 31, 33, 76, 30, 32, 72, 29, 30, 68, 29, 30, 67, 29, 30, 67, 28, 30, 67,
	18, 19, 37, 18, 19, 37, 18, 19, 37, 19, 20, 39, 20, 20, 42, 21, 22, 46, 23, 24, 51, 25, 26, 57, 26, 28, 62, 28, 29, 66, 26, 27, 58, 26, 27, 60, 27, 28, 61, 27, 28, 62, 27, 28, 63, 28, 30, 67,
	17, 18, 31, 17, 17, 31, 17, 18, 31, 18, 18, 33, 18, 19, 35, 19, 20, 39, 21, 22, 44, 23, 24, 49, 22, 23, 45, 23, 24, 48, 24, 25, 52, 25, 26, 55, 26, 27, 59, 27, 28, 62, 28, 29, 67, 30, 32, 72,
	16, 17, 27, 16, 17, 27, 17, 17, 27, 17, 17, 29, 18, 18, 31, 18, 19, 34, 20, 20, 38, 18, 18, 31, 19, 20, 37, 21, 21, 41, 22, 23, 46, 24, 25, 53, 25, 26, 58, 27, 28, 62, 28, 29, 67, 30, 31, 71,
	16, 16, 24, 16, 16, 24, 16, 17, 25, 16, 17, 25, 17, 17, 25, 16, 16, 22, 16, 16, 23, 17, 17, 26, 18, 18, 29, 19, 19, 35, 20, 21, 41, 22, 23, 47, 24, 24, 53, 25, 26, 58, 26, 27, 62, 27, 29, 64,
	16, 16, 22, 16, 16, 22, 15, 16, 21, 15, 15, 19, 15, 15, 18, 15, 15, 18, 15, 15, 19, 16, 16, 22, 17, 17, 25, 18, 18, 29, 19, 19, 35, 20, 20, 40, 21, 22, 44, 23, 23, 50, 24, 25, 53, 25, 26, 56,
	14, 15, 18, 14, 15, 18, 14, 14, 17, 14, 14, 16, 14, 14, 16, 14, 14, 16, 14, 14, 17, 15, 15, 19, 16, 16, 21, 16, 17, 25, 17, 18, 29, 18, 19, 33, 19, 20, 38, 21, 21, 42, 22, 22, 46, 22, 23, 49,
];

const GLOW_W = 32;
const GLOW_H = 18;
const NOISE = 16;
const FULL = 96;
const OWN = 12;
const SPREAD_WIDE = 0.6;
export const SPREAD_LOCAL = 0.25;
const MIN_LIGHT = 20;

const backdrops = new Map();
function backdropFor(width, height) {
	const key = `${width}x${height}`;
	let backdrop = backdrops.get(key);
	if (backdrop) return backdrop;

	backdrop = new Uint8ClampedArray(width * height * 3);
	for (let y = 0; y < height; y++) {
		const fy = Math.min(Math.max(((y + 0.5) * BACKDROP_H) / height - 0.5, 0), BACKDROP_H - 1);
		const y0 = Math.floor(fy);
		const y1 = Math.min(y0 + 1, BACKDROP_H - 1);
		const ty = fy - y0;
		for (let x = 0; x < width; x++) {
			const fx = Math.min(Math.max(((x + 0.5) * BACKDROP_W) / width - 0.5, 0), BACKDROP_W - 1);
			const x0 = Math.floor(fx);
			const x1 = Math.min(x0 + 1, BACKDROP_W - 1);
			const tx = fx - x0;
			for (let k = 0; k < 3; k++) {
				const top = BACKDROP[(y0 * BACKDROP_W + x0) * 3 + k] * (1 - tx) + BACKDROP[(y0 * BACKDROP_W + x1) * 3 + k] * tx;
				const bottom = BACKDROP[(y1 * BACKDROP_W + x0) * 3 + k] * (1 - tx) + BACKDROP[(y1 * BACKDROP_W + x1) * 3 + k] * tx;
				backdrop[(y * width + x) * 3 + k] = top * (1 - ty) + bottom * ty;
			}
		}
	}
	backdrops.set(key, backdrop);
	return backdrop;
}

function pushPull(sums, light, width, height) {
	const colors = new Float32Array(width * height * 3);
	if (width === 1 && height === 1) {
		for (let k = 0; k < 3; k++) colors[k] = light[0] > 0 ? sums[k] / light[0] : 1;
		return colors;
	}

	const parentWidth = Math.ceil(width / 2);
	const parentHeight = Math.ceil(height / 2);
	const parentSums = new Float32Array(parentWidth * parentHeight * 3);
	const parentLight = new Float32Array(parentWidth * parentHeight);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const cell = y * width + x;
			const parent = (y >> 1) * parentWidth + (x >> 1);
			parentLight[parent] += light[cell];
			for (let k = 0; k < 3; k++) parentSums[parent * 3 + k] += sums[cell * 3 + k];
		}
	}
	const parentColors = pushPull(parentSums, parentLight, parentWidth, parentHeight);

	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const cell = y * width + x;
			const parent = (y >> 1) * parentWidth + (x >> 1);
			const own = Math.min(light[cell] / OWN, 1);
			for (let k = 0; k < 3; k++) {
				const color = light[cell] > 0 ? sums[cell * 3 + k] / light[cell] : 0;
				colors[cell * 3 + k] = color * own + parentColors[parent * 3 + k] * (1 - own);
			}
		}
	}
	return colors;
}

function presetGlowPixels(data, width, height, spread = SPREAD_WIDE) {
	const backdrop = backdropFor(width, height);
	const sums = new Float32Array(GLOW_W * GLOW_H * 3);
	const light = new Float32Array(GLOW_W * GLOW_H);
	let total = 0;

	for (let y = 0; y < height; y++) {
		const row = Math.floor((y * GLOW_H) / height) * GLOW_W;
		for (let x = 0; x < width; x++) {
			const pixel = (y * width + x) * 4;
			const back = (y * width + x) * 3;
			const r = data[pixel];
			const g = data[pixel + 1];
			const b = data[pixel + 2];
			const above = Math.max(r - backdrop[back], g - backdrop[back + 1], b - backdrop[back + 2]);
			if (above <= NOISE) continue;

			const max = Math.max(r, g, b);
			const saturation = (max - Math.min(r, g, b)) / max;
			const strength = Math.min((above - NOISE) / (FULL - NOISE), 1);
			const weight = strength * strength * (3 - 2 * strength) * (0.2 + 0.8 * saturation);
			const cell = row + Math.floor((x * GLOW_W) / width);
			sums[cell * 3] += (weight * r) / max;
			sums[cell * 3 + 1] += (weight * g) / max;
			sums[cell * 3 + 2] += (weight * b) / max;
			light[cell] += weight;
			total += weight;
		}
	}
	if (total < MIN_LIGHT) return null;

	const colors = pushPull(sums, light, GLOW_W, GLOW_H);
	const glow = new Uint8ClampedArray(GLOW_W * GLOW_H * 4);
	for (let cell = 0; cell < GLOW_W * GLOW_H; cell++) {
		const brightness = spread + (1 - spread) * Math.min(light[cell] / OWN, 1);
		for (let k = 0; k < 3; k++) glow[cell * 4 + k] = colors[cell * 3 + k] * brightness * 255;
		glow[cell * 4 + 3] = 255;
	}
	return glow;
}

function glowDataUrl(image, spread) {
	try {
		const width = image.naturalWidth;
		const height = image.naturalHeight;
		const source = document.createElement('canvas');
		source.width = width;
		source.height = height;
		const sourceContext = source.getContext('2d', {willReadFrequently: true});
		sourceContext.drawImage(image, 0, 0);
		const pixels = presetGlowPixels(sourceContext.getImageData(0, 0, width, height).data, width, height, spread);
		if (!pixels) return null;

		const target = document.createElement('canvas');
		target.width = GLOW_W;
		target.height = GLOW_H;
		target.getContext('2d').putImageData(new ImageData(pixels, GLOW_W, GLOW_H), 0, 0);
		return target.toDataURL();
	} catch {
		return null;
	}
}

const glows = new Map();

export function presetGlow(image, spread = SPREAD_WIDE) {
	const key = `${spread} ${image.currentSrc || image.src}`;
	if (!glows.has(key)) glows.set(key, glowDataUrl(image, spread));
	return glows.get(key);
}
