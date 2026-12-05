// TypeScript declarations for fire-design/app-shell/testing (packages/fire-app-shell/testing.mjs).

export declare function checkApiOperationParity(opts: {
  rootDir: string;
  validOperations: Iterable<string>;
  extensions?: string[];
  callPattern?: RegExp;
}): {
  ok: boolean;
  filesChecked: number;
  referenced: string[];
  unknown: Array<{ file: string; line: number; operation: string }>;
};

export declare function checkRestPathParity(opts: {
  rootDir: string;
  validPaths: Array<string | RegExp>;
  prefix?: string;
  extensions?: string[];
}): {
  ok: boolean;
  filesChecked: number;
  referenced: string[];
  unknown: Array<{ file: string; line: number; path: string }>;
};

export declare function checkScreenContracts(opts: {
  rootDir: string;
  extensions?: string[];
  rules?: Array<{ id: string; re: RegExp; message: string }>;
  ignoreFiles?: Array<string | RegExp>;
  allow?: Record<string, boolean | Array<string | RegExp>>;
}): {
  ok: boolean;
  filesChecked: number;
  violations: Array<{ file: string; line: number; rule: string; message: string }>;
};

export declare function runFireLint(opts: {
  targets?: string[];
  cssTargets?: string[];
  surface?: 'app' | 'website' | 'phone' | 'email';
  cwd?: string;
}): {
  ok: boolean;
  markup: unknown;
  css: unknown;
  errors: string[];
};
