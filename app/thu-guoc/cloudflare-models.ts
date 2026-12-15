export const cloudflareModels = {
  '4b': 'FLUX.2 Klein 4B',
  '9b': 'FLUX.2 Klein 9B',
} as const;

export type CloudflareModel = keyof typeof cloudflareModels;

export function isCloudflareModel(value: unknown): value is CloudflareModel {
  return value === '4b' || value === '9b';
}

export function cloudflareModelPath(model: CloudflareModel) {
  return `@cf/black-forest-labs/flux-2-klein-${model}`;
}
