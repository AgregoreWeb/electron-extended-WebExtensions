#!/usr/bin/env node

/*
  Builds the preloads.cjs file by injecting the apiSpecs
  content into the raw preloads content
*/

import fs from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

const preloadsRawFile = join(__dirname, 'preloads-raw.js')
const preloadsRaw = fs.readFileSync(preloadsRawFile, 'utf8')

const specFile = join(__dirname, 'apiSpecs.js')
const specRaw = fs.readFileSync(specFile, 'utf8')

/*
  Preloads must stay CommonJS: sandboxed renderer processes
  can't use ESM imports in preload scripts.
  Strip the ESM export keywords from the injected spec content.
*/
const processedSpec = specRaw
  .replace(/^export /gm, '')
  .replace(/^export \{[\s\S]*?\}\n/gm, '')

// Update this if new exports get added to the file
const injectionPoint = 'const { FUNCTION, EVENT, SETTING, makeEvent, spec } = require(\'./apiSpecs\')'
const preloadsFinal = preloadsRaw.replace(injectionPoint, processedSpec)

// Emit as .cjs: this package is "type": "module", and Electron 45+ resolves
// preload scripts as ESM based on the nearest package.json, which breaks the
// `require('electron')` at the top of the preload. The .cjs extension forces
// CommonJS resolution regardless of the package type.
const preloadsFile = join(__dirname, 'preloads.cjs')

fs.writeFileSync(preloadsFile, preloadsFinal)
