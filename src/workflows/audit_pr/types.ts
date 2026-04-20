import { z } from '@outputai/core';

export const auditInputSchema = z
  .object( {
    diff: z.string().optional().describe( 'Unified git diff to audit' ),
    filePath: z.string().optional().describe( 'Absolute or repo-relative path to a single file to audit' )
  } )
  .refine( ( v ) => Boolean( v.diff ) || Boolean( v.filePath ), {
    message: 'Provide either `diff` or `filePath`.'
  } );

export const fileSchema = z.object( {
  path: z.string(),
  content: z.string()
} );

export const filesPayloadSchema = z.object( {
  files: z.array( fileSchema )
} );

export const violationCategory = z.enum( [ 'color', 'spacing', 'radius', 'typography', 'other' ] );
export const violationSeverity = z.enum( [ 'error', 'warning' ] );

export const violationSchema = z.object( {
  file: z.string(),
  line: z.number().int().nonnegative(),
  snippet: z.string().describe( 'Exact offending substring from the source' ),
  category: violationCategory,
  suggestedToken: z.string().nullable().describe( 'Closest matching token path, or null if no good match' ),
  severity: violationSeverity,
  reasoning: z.string()
} );

export const auditReportSchema = z.object( {
  violations: z.array( violationSchema ),
  filesAnalyzed: z.array( z.string() ),
  summary: z.string()
} );

export const analyzePayloadSchema = z.object( {
  files: z.array( fileSchema ),
  tokens: z.string().describe( 'Stringified tokens.json content' )
} );

export type AuditInput = z.infer<typeof auditInputSchema>;
export type File = z.infer<typeof fileSchema>;
export type Violation = z.infer<typeof violationSchema>;
export type AuditReport = z.infer<typeof auditReportSchema>;
