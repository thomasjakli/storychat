import { failureCode, loreErrors } from '../../shared/errors.ts';

function isLoreError(code: string | undefined): code is keyof typeof loreErrors {
  return code !== undefined && Object.hasOwn(loreErrors, code);
}
const safeProviderErrors: Record<string, string> = {
  discovery_busy: 'Another request is running. Wait for it to finish and try again.',
  discovery_kept_full: 'Your kept collection is full. Remove one before keeping another.',
  discovery_limit: 'Discovery reached its request history limit.',
  discovery_timeout: 'Story discovery took too long. Your previous stories are still here.',
  capacity:
    'Media storage is full. Remove unused images or increase the configured storage capacity.',
  sign_in_required:
    'ChatGPT sign-in is required. Stop the server and run the local onboarding helper.',
  model_unavailable:
    'The selected ChatGPT model is unavailable. Select one from the authorized catalog.',
  provider_unconfigured: 'Configure one ChatGPT account ID and model on the server, then restart.',
  provider_configuration:
    'Configure STORYCHAT_ACCOUNT_ID and STORYCHAT_MODEL after local sign-in and catalog discovery, then restart.',
  provider_unavailable:
    'ChatGPT is unavailable. Check the protected runtime and complete local sign-in if needed.',
  invalid_output:
    'The response failed state validation. No model state was applied. Retry explicitly when ready.',
  context_limit:
    'Protected story information exceeds the reply context budget. Review Always include lore, long character/persona definitions, pinned or corrected facts, and memory-removal rules before retrying. Stored history has not been removed.',
  story_limit:
    'This story reached the supported transcript or request-history capacity. Preserve a stopped-instance database/media snapshot before continuing in a new story; see deploy/README.md#backup-and-restore. Existing history is preserved.',
  transfer_limit:
    'This notebook exceeds the portable transfer size limit. Preserve a stopped-instance database/media snapshot for full recovery; see deploy/README.md#backup-and-restore. The JSON backup helper has the same logical size limit. Do not delete history to make an export fit.',
  runtime_locked:
    'The credential runtime is locked. Stop the other process. On Windows after a crash, verify every runtime process is stopped before manually removing its lock file. Never delete Linux lock files.',
  runtime_lock_unavailable:
    'Linux runtime locking requires util-linux flock and accessible persistent volumes.',
  subscription_sharing_usage_unavailable:
    'ChatGPT allowance or access is unavailable. Your story and draft are preserved.',
};
export function publicFailure(error: unknown) {
  const code = failureCode(error) ?? 'startup_failed';
  if (isLoreError(code)) return { code, message: loreErrors[code] };
  if (safeProviderErrors[code]) return { code, message: safeProviderErrors[code] };
  if (['invalid', 'not_found', 'conflict'].includes(code))
    return {
      code,
      message:
        code === 'conflict'
          ? 'The story changed or a turn is already pending. Refresh before continuing.'
          : code === 'not_found'
            ? 'That record was not found.'
            : 'Check the supplied fields and source references.',
    };
  return {
    code: 'generation_failed',
    message:
      'The request did not complete and no model state was applied. Check provider access before explicitly retrying.',
  };
}

export function failureStatus(error: unknown): number {
  const code = failureCode(error);
  if (code === 'not_found') return 404;
  if (
    [
      'conflict',
      'story_limit',
      'capacity',
      'discovery_busy',
      'discovery_kept_full',
      'discovery_limit',
    ].includes(code ?? '')
  )
    return 409;
  if (code === 'transfer_limit') return 413;
  if (code === 'context_limit') return 422;
  if (code === 'invalid' || isLoreError(code)) return 400;
  return 500;
}
