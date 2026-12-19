export function randomHex(bytes = 16) {
  const arr = new Uint8Array(bytes);
  const cryptoObj = globalThis.crypto;
  if (cryptoObj?.getRandomValues) cryptoObj.getRandomValues(arr);
  else {
    for (let i = 0; i < bytes; i += 1) arr[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < arr.length; i += 1) out += arr[i].toString(16).padStart(2, '0');
  return out;
}

export function uid(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}${randomHex(4)}`;
}
