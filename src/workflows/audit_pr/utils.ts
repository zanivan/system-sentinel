import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { File } from './types.js';

export async function readTokens(): Promise<string> {
  const path = resolve( process.cwd(), 'tokens.json' );
  return await readFile( path, 'utf8' );
}

export function parseUnifiedDiff( diff: string ): File[] {
  const files = new Map<string, string[]>();
  let currentPath: string | null = null;

  for ( const rawLine of diff.split( '\n' ) ) {
    if ( rawLine.startsWith( '+++ b/' ) ) {
      currentPath = rawLine.slice( 6 );
      if ( !files.has( currentPath ) ) files.set( currentPath, [] );
      continue;
    }
    if ( rawLine.startsWith( '+++ ' ) ) {
      currentPath = rawLine.slice( 4 ).trim();
      if ( currentPath === '/dev/null' ) {
        currentPath = null;
      } else if ( !files.has( currentPath ) ) {
        files.set( currentPath, [] );
      }
      continue;
    }
    if ( rawLine.startsWith( '+' ) && !rawLine.startsWith( '+++' ) && currentPath ) {
      files.get( currentPath )!.push( rawLine.slice( 1 ) );
    }
  }

  return Array.from( files.entries() ).map( ( [ path, lines ] ) => ( {
    path,
    content: lines.join( '\n' )
  } ) );
}
