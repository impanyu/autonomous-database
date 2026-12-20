import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {reference,FILE} from './_reference.mjs';
// docs/reference.md is what the platform says about itself: it must be written again whenever a class, a field or an
// action changes (node platform/tests/_reference.mjs).
test('the reference in the docs is what the platform says about itself now',async()=>{
 assert.equal(fs.readFileSync(FILE,'utf8'),await reference(),'docs/reference.md is out of date: run  node platform/tests/_reference.mjs');
});
