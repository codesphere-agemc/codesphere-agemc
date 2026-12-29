import { registerPlugin } from '@capacitor/core';

// The app's own native helper (android/.../CodeSphereNativePlugin.java).
export const CodeSphereNative = registerPlugin('CodeSphereNative');

// { pushReady, backgroundCheck, security }. Older APKs without the helper answer "not ready".
export async function nativeInfo() {
  try {
    return await CodeSphereNative.info();
  } catch {
    return { pushReady: false };
  }
}
