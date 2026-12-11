const INTERLACE_PASSES = [
	[0, 8],
	[4, 8],
	[2, 4],
	[1, 2],
];

function skipSubBlocks(bytes, pos) {
	while (pos < bytes.length && bytes[pos] !== 0) pos += bytes[pos] + 1;
	return pos + 1;
}

function joinSubBlocks(bytes, start, end) {
	let length = 0;
	for (let pos = start; pos < end - 1; pos += bytes[pos] + 1) length += bytes[pos];
	const data = new Uint8Array(length);
	let offset = 0;
	for (let pos = start; pos < end - 1; pos += bytes[pos] + 1) {
		data.set(bytes.subarray(pos + 1, pos + 1 + bytes[pos]), offset);
		offset += bytes[pos];
	}
	return data;
}

function decodeLzw(data, minCodeSize, pixelCount) {
	const pixels = new Uint8Array(pixelCount);
	const clearCode = 1 << minCodeSize;
	const endCode = clearCode + 1;
	const prefix = new Uint16Array(4096);
	const suffix = new Uint8Array(4096);
	const stack = new Uint8Array(4097);
	for (let i = 0; i < clearCode; i++) suffix[i] = i;

	let codeSize = minCodeSize + 1;
	let codeMask = (1 << codeSize) - 1;
	let nextCode = endCode + 1;
	let previous = -1;
	let firstByte = 0;
	let bits = 0;
	let datum = 0;
	let pos = 0;
	let written = 0;

	while (written < pixelCount) {
		while (bits < codeSize && pos < data.length) {
			datum |= data[pos++] << bits;
			bits += 8;
		}
		if (bits < codeSize) break;
		const code = datum & codeMask;
		datum >>>= codeSize;
		bits -= codeSize;

		if (code === clearCode) {
			codeSize = minCodeSize + 1;
			codeMask = (1 << codeSize) - 1;
			nextCode = endCode + 1;
			previous = -1;
			continue;
		}
		if (code === endCode) break;
		if (previous === -1) {
			pixels[written++] = suffix[code];
			previous = firstByte = code;
			continue;
		}

		let top = 0;
		let current = code;
		if (code >= nextCode) {
			stack[top++] = firstByte;
			current = previous;
		}
		while (current >= clearCode) {
			stack[top++] = suffix[current];
			current = prefix[current];
		}
		firstByte = suffix[current];
		stack[top++] = firstByte;

		if (nextCode < 4096) {
			prefix[nextCode] = previous;
			suffix[nextCode] = firstByte;
			nextCode++;
			if (nextCode > codeMask && codeSize < 12) {
				codeSize++;
				codeMask = (1 << codeSize) - 1;
			}
		}
		previous = code;
		while (top > 0 && written < pixelCount) pixels[written++] = stack[--top];
	}
	return pixels;
}

function rowOrder(height, interlaced) {
	const rows = new Uint16Array(height);
	if (!interlaced) {
		for (let i = 0; i < height; i++) rows[i] = i;
		return rows;
	}
	let i = 0;
	for (const [start, step] of INTERLACE_PASSES) {
		for (let row = start; row < height; row += step) rows[i++] = row;
	}
	return rows;
}

export function* gifFrames(bytes) {
	const signature = String.fromCharCode(...bytes.subarray(0, 6));
	if (signature !== 'GIF87a' && signature !== 'GIF89a') throw new Error('Not a GIF');

	let pos = 6;
	const readUint16 = () => {
		const value = bytes[pos] | (bytes[pos + 1] << 8);
		pos += 2;
		return value;
	};
	const readPalette = flags => {
		if (!(flags & 0x80)) return null;
		const size = 3 << ((flags & 7) + 1);
		const palette = bytes.subarray(pos, pos + size);
		pos += size;
		return palette;
	};
	const width = readUint16();
	const height = readUint16();
	const screenFlags = bytes[pos];
	pos += 3;
	const globalPalette = readPalette(screenFlags);

	const image = new Uint8ClampedArray(width * height * 4);
	let saved = null;
	let previousFrame = null;
	let disposal = 0;
	let delay = 0;
	let transparent = -1;

	while (pos < bytes.length) {
		const block = bytes[pos++];
		if (block === 0x3b) return;
		if (block === 0x21) {
			const label = bytes[pos++];
			if (label === 0xf9 && bytes[pos] >= 4) {
				const flags = bytes[pos + 1];
				disposal = (flags >> 2) & 7;
				delay = bytes[pos + 2] | (bytes[pos + 3] << 8);
				transparent = flags & 1 ? bytes[pos + 4] : -1;
			}
			pos = skipSubBlocks(bytes, pos);
			continue;
		}
		if (block !== 0x2c) return;

		const left = readUint16();
		const top = readUint16();
		const frameWidth = readUint16();
		const frameHeight = readUint16();
		const flags = bytes[pos++];
		const palette = readPalette(flags) ?? globalPalette;
		const minCodeSize = bytes[pos++];
		const dataStart = pos;
		pos = skipSubBlocks(bytes, pos);
		const pixels = decodeLzw(joinSubBlocks(bytes, dataStart, pos), minCodeSize, frameWidth * frameHeight);

		if (previousFrame?.disposal === 2) {
			for (let y = previousFrame.top; y < Math.min(previousFrame.top + previousFrame.height, height); y++) {
				const start = (y * width + previousFrame.left) * 4;
				image.fill(0, start, start + Math.min(previousFrame.width, width - previousFrame.left) * 4);
			}
		} else if (previousFrame?.disposal === 3 && saved) {
			image.set(saved);
		}
		saved = disposal === 3 ? image.slice() : null;

		if (palette) {
			const rows = rowOrder(frameHeight, flags & 0x40);
			const colors = palette.length / 3;
			for (let i = 0; i < frameHeight; i++) {
				const y = top + rows[i];
				if (y >= height) continue;
				let source = i * frameWidth;
				let target = (y * width + left) * 4;
				for (let x = 0; x < frameWidth && left + x < width; x++, source++, target += 4) {
					const index = pixels[source];
					if (index === transparent || index >= colors) continue;
					image[target] = palette[index * 3];
					image[target + 1] = palette[index * 3 + 1];
					image[target + 2] = palette[index * 3 + 2];
					image[target + 3] = 255;
				}
			}
		}

		yield {width, height, rgba: image.slice(), delay};
		previousFrame = {disposal, left, top, width: frameWidth, height: frameHeight};
		disposal = 0;
		delay = 0;
		transparent = -1;
	}
}

const CACHE_SIZE = 3;
const cache = new Map();

async function fetchGif(url, onProgress) {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${url}: ${response.status}`);
	const total = Number(response.headers.get('content-length')) || 0;
	if (!response.body || !total) return new Uint8Array(await response.arrayBuffer());

	const reader = response.body.getReader();
	const chunks = [];
	let received = 0;
	for (;;) {
		const {done, value} = await reader.read();
		if (done) break;
		chunks.push(value);
		received += value.length;
		onProgress?.(Math.min(received / total, 1));
	}
	const bytes = new Uint8Array(received);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	return bytes;
}

async function decodeGif(url, onProgress) {
	const bytes = await fetchGif(url, onProgress);
	const frames = [];
	let width = 0;
	let height = 0;
	let sliceStart = performance.now();
	for (const frame of gifFrames(bytes)) {
		width = frame.width;
		height = frame.height;
		frames.push({image: new ImageData(frame.rgba, width, height), delay: frame.delay});
		if (performance.now() - sliceStart > 8) {
			await new Promise(resolve => setTimeout(resolve));
			sliceStart = performance.now();
		}
	}
	if (!frames.length) throw new Error(`${url}: no frames`);
	return {width, height, frames};
}

export function loadGifFrames(url, onProgress) {
	let entry = cache.get(url);
	if (entry) {
		cache.delete(url);
	} else {
		entry = decodeGif(url, onProgress);
		entry.catch(() => cache.get(url) === entry && cache.delete(url));
	}
	cache.set(url, entry);
	while (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
	return entry;
}

export const frameDelayMs = delay => (delay < 2 ? 10 : delay) * 10;
