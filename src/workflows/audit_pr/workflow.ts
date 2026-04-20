import { workflow } from '@outputai/core';
import { analyzeCode, loadCode, reportViolation } from './steps.js';
import { readTokens } from './utils.js';
import { auditInputSchema, auditReportSchema } from './types.js';

export default workflow( {
  name: 'audit_pr',
  description: 'Audit a git diff or file for hardcoded CSS values that should be design tokens',
  inputSchema: auditInputSchema,
  outputSchema: auditReportSchema,
  fn: async ( input ) => {
    const tokens = await readTokens();
    const { files } = await loadCode( input );
    const report = await analyzeCode( { files, tokens } );
    await reportViolation( report );
    return report;
  },
  options: {
    activityOptions: {
      retry: {
        maximumAttempts: 3
      }
    }
  }
} );
