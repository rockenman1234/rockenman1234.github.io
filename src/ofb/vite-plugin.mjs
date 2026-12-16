import { loadData } from './data.mjs';
import { inject } from './inject.mjs';

/**
 * Builds the /openforbussiness/ pages from the versioned data files.
 *
 * The same code path runs for `vite dev` and `vite build`, so the preview is
 * the published markup. Invalid data throws here and fails the build.
 */
export function openForBusiness(root) {
  return {
    name: 'open-for-business',

    async buildStart() {
      await loadData(root);
    },

    async transformIndexHtml(html, ctx) {
      const filename = String(ctx.filename ?? '').replaceAll('\\', '/');
      if (!filename.includes('/openforbussiness/')) return html;
      const db = await loadData(root);
      return inject(html, db);
    },
  };
}
