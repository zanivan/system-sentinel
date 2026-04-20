import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { step, z } from '@outputai/core';
import { generateText, Output } from '@outputai/llm';
import {
  analyzePayloadSchema,
  auditInputSchema,
  auditReportSchema,
  filesPayloadSchema
} from './types.js';
import { parseUnifiedDiff } from './utils.js';

export const loadCode = step( {
  name: 'load_code',
  description: 'Load code to audit from a unified diff or from a file path',
  inputSchema: auditInputSchema,
  outputSchema: filesPayloadSchema,
  fn: async ( input ) => {
    if ( input.diff ) {
      return { files: parseUnifiedDiff( input.diff ) };
    }
    const absPath = resolve( process.cwd(), input.filePath! );
    const content = await readFile( absPath, 'utf8' );
    return { files: [ { path: input.filePath!, content } ] };
  }
} );

export const analyzeCode = step( {
  name: 'analyze_code',
  description: 'Audit CSS code against design tokens and flag hardcoded values',
  inputSchema: analyzePayloadSchema,
  outputSchema: auditReportSchema,
  fn: async ( input ) => {
    const filesText = input.files
      .map( ( f ) => `=== FILE: ${ f.path } ===\n${ f.content }` )
      .join( '\n\n' );

    const { output } = await generateText( {
      prompt: 'audit_compliance@v1',
      variables: {
        tokens: input.tokens,
        filesText
      },
      output: Output.object( { schema: auditReportSchema } )
    } );

    return output;
  }
} );

export const reportViolation = step( {
  name: 'report_violation',
  description: 'Format and emit audit findings to the run logs',
  inputSchema: auditReportSchema,
  outputSchema: z.object( {
    formatted: z.string(),
    errorCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative()
  } ),
  fn: async ( report ) => {
    const errorCount = report.violations.filter( ( v ) => v.severity === 'error' ).length;
    const warningCount = report.violations.filter( ( v ) => v.severity === 'warning' ).length;

    const lines: string[] = [];
    lines.push( `Audit complete — ${ errorCount } error(s), ${ warningCount } warning(s)` );
    lines.push( `Files analyzed: ${ report.filesAnalyzed.join( ', ' ) || '(none)' }` );
    lines.push( '' );
    for ( const v of report.violations ) {
      const tokenHint = v.suggestedToken ? ` → ${ v.suggestedToken }` : '';
      lines.push( `[${ v.severity.toUpperCase() }] ${ v.file }:${ v.line } ${ v.category } "${ v.snippet }"${ tokenHint }` );
      lines.push( `    ${ v.reasoning }` );
    }
    const formatted = lines.join( '\n' );
    console.log( formatted );

    return { formatted, errorCount, warningCount };
  }
} );
