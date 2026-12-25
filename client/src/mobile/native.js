import { registerPlugin } from '@capacitor/core';

// The app's own native helper (android/.../CodeSphereNativePlugin.java).
const CodeSphereNative = registerPlugin('CodeSphereNative');

// { pushReady }. Older APKs without the helper answer "not ready".
export async function nativeInfo() {
  try {
    return await CodeSphereNative.info();
  } catch {
    return { pushReady: false };
  }
}
