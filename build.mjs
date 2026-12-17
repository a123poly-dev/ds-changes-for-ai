import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

const options = {
  entryPoints: ['src/widget/code.tsx'],
  bundle: true,
  outfile: 'dist/code.js',
  target: 'es2017',
  jsxFactory: 'figma.widget.h',
  jsxFragment: 'figma.widget.Fragment',
  loader: { '.svg': 'text' },
  logLevel: 'info',
};

if (watch) {
  const context = await esbuild.context(options);
  await context.watch();
} else {
  await esbuild.build(options);
}
