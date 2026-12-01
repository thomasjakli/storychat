import { failureCode } from '../shared/errors.ts';
/** One instance-wide inference job, independently of browser connection lifetime. */
export function createGenerationQueue(publicCode: (error: unknown) => string) {
  const jobs = new Set<Promise<void>>();
  let active = false;
  return {
    get active() {
      return active;
    },
    jobs,
    start(
      generate: () => Promise<unknown>,
      commit: (output: unknown) => unknown,
      markFailed: (code: string) => unknown,
    ) {
      if (active)
        throw Object.assign(Error('The instance is already generating.'), { code: 'conflict' });
      active = true;
      const job = Promise.resolve()
        .then(generate)
        .then(commit)
        .then(() => {})
        .catch((error) => {
          try {
            markFailed(publicCode(error));
          } catch (persistenceError) {
            // Never log provider bodies, story content or arbitrary exception messages.
            const code = failureCode(persistenceError);
            console.error(
              'Could not persist generation failure.',
              /^[a-z_]{1,40}$/.test(code ?? '') ? code : 'persistence_failure',
            );
          }
        })
        .finally(() => {
          active = false;
          jobs.delete(job);
        });
      jobs.add(job);
    },
  };
}
