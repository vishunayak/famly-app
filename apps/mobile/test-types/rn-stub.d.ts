// Minimal ambient declaration used ONLY by tsconfig.test.json when tracing
// `import type` references through context/FamlyV1Context.tsx in Node tests.
declare module 'react-native' {
  export const Linking: any;
  export const Platform: any;
}
