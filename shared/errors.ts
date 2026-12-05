import type { ApiFailure } from './contracts.ts';

export const loreErrors = {
  lore_title_required: 'Enter a title for this lore entry.',
  lore_background_required: 'Enter background text for this lore entry.',
  lore_title_too_long: 'Use 100 characters or fewer for the title.',
  lore_background_too_long: 'Use 12,000 characters or fewer for the background.',
  lore_entry_limit: 'This story already has 120 lore entries. Remove one before adding another.',
  lore_text_limit:
    'Shorten a lore entry. All saved titles and backgrounds can use up to 120,000 characters.',
  lore_always_include_limit:
    'Always include is full. Shorten an entry or turn off Always include for one.',
};

export const clientErrors: Record<string, string> = {
  ...loreErrors,
  discovery_busy: 'Another request is running. Wait for it to finish and try again.',
  discovery_kept_full: 'Your kept collection is full. Remove one before keeping another.',
  discovery_limit: 'Discovery reached its request history limit.',
  invalid_output: 'The reply did not pass story-state validation',
  generation_failed: 'Check the ChatGPT connection and try again explicitly when ready',
  interrupted: 'The server stopped before this reply completed',
  sign_in_required: 'Connect ChatGPT with the local onboarding helper on the server first',
  provider_unavailable: 'Check the protected ChatGPT runtime and complete sign-in if needed',
  model_unavailable:
    'Select an available model from the authorized catalog in server configuration',
  subscription_sharing_usage_unavailable:
    'ChatGPT allowance or account access is currently unavailable',
  context_limit:
    'The reply has too much required story information. Review Always include lore, pinned memories, and long definitions.',
  invalid: 'Check the supplied fields and try again.',
  unauthorized: 'Open the notebook to continue.',
  not_found: 'This record is no longer available.',
  conflict: 'This record changed. Refresh before trying again.',
  too_large: 'This file is too large.',
  capacity: 'Media storage is full. Remove unused images in Settings before uploading again.',
  story_limit: 'Story capacity reached. Back up the stopped instance before starting a new story.',
  transfer_limit:
    'This notebook exceeds the transfer limit. Use a full instance backup for recovery.',
};
export function clientError(code: unknown): string {
  return typeof code === 'string'
    ? (clientErrors[code] ?? 'This action could not be completed.')
    : 'This action could not be completed.';
}
export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number, message = clientError(code)) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'This action could not be completed.';
}
export function failureCode(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;
}
export function isApiFailure(value: unknown): value is ApiFailure {
  return (
    !!value &&
    typeof value === 'object' &&
    'code' in value &&
    typeof value.code === 'string' &&
    'message' in value &&
    typeof value.message === 'string'
  );
}
