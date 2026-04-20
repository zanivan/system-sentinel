import { evaluator, EvaluationBooleanResult, z } from '@outputai/core';
import { generateText, Output } from '@outputai/llm';
import { auditReportSchema, violationCategory } from './types.js';

const judgeInputSchema = z.object( {
  report: auditReportSchema,
  expectedViolations: z
    .array(
      z.object( {
        snippet: z.string(),
        category: violationCategory
      } )
    )
    .describe( 'Fixture violations the auditor should have caught' )
} );

const judgeOutputSchema = z.object( {
  passes: z.boolean(),
  confidence: z.number().min( 0 ).max( 1 ),
  missed: z.array( z.string() ),
  reasoning: z.string()
} );

export const complianceTest = evaluator( {
  name: 'compliance_test',
  description: 'LLM judge verifying the auditor caught every seeded hardcoded value',
  inputSchema: judgeInputSchema,
  fn: async ( input ) => {
    const { output } = await generateText( {
      prompt: 'judge_compliance@v1',
      variables: {
        report: JSON.stringify( input.report, null, 2 ),
        expected: JSON.stringify( input.expectedViolations, null, 2 )
      },
      output: Output.object( { schema: judgeOutputSchema } )
    } );

    const reasoning = output.missed.length
      ? `${ output.reasoning } Missed: ${ output.missed.join( ', ' ) }`
      : output.reasoning;

    return new EvaluationBooleanResult( {
      value: output.passes,
      confidence: output.confidence,
      reasoning
    } );
  }
} );
